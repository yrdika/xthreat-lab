import {
  ArchetypeMeta,
  ArchetypeSummary,
  FootballEvent,
  PlayerStats,
  ScoredEvent,
  XTModelResult,
  ZoneStats,
} from './types';
import { coordToZone, GRID_COLS, GRID_ROWS, solveXT } from './xtSolver';
import { ARCHETYPE_METAS, getArchetypeEvents } from './syntheticMatches';

export function scoreEvents(events: FootballEvent[], model: XTModelResult): ScoredEvent[] {
  return events.map((ev) => {
    const start = coordToZone(ev.startX, ev.startY);
    const end = coordToZone(ev.endX, ev.endY);
    const startXt = model.grid[start.row][start.col];
    const endXt = model.grid[end.row][end.col];

    let deltaXt = 0;
    let counterXtConceded = 0;

    if (ev.actionType !== 'shot') {
      if (ev.outcome === 'success') {
        deltaXt = endXt - startXt;
      } else if (ev.outcome === 'turnover') {
        const oppRow = GRID_ROWS - 1 - end.row;
        const oppCol = GRID_COLS - 1 - end.col;
        counterXtConceded = model.grid[oppRow][oppCol];
      }
    }

    return {
      ...ev,
      startCol: start.col,
      startRow: start.row,
      endCol: end.col,
      endRow: end.row,
      startXt,
      endXt,
      deltaXt,
      counterXtConceded,
    };
  });
}

export function computePlayerStats(scoredEvents: ScoredEvent[]): PlayerStats[] {
  const byPlayer = new Map<
    string,
    {
      position: ScoredEvent['position'];
      matches: Set<string>;
      passXt: number;
      carryXt: number;
      counterXtConceded: number;
      passesAttempted: number;
      passesCompleted: number;
      carriesAttempted: number;
      carriesCompleted: number;
      progressiveActions: number;
      turnovers: number;
      shots: number;
      shotXg: number;
    }
  >();

  for (const ev of scoredEvents) {
    let entry = byPlayer.get(ev.player);
    if (!entry) {
      entry = {
        position: ev.position,
        matches: new Set<string>(),
        passXt: 0,
        carryXt: 0,
        counterXtConceded: 0,
        passesAttempted: 0,
        passesCompleted: 0,
        carriesAttempted: 0,
        carriesCompleted: 0,
        progressiveActions: 0,
        turnovers: 0,
        shots: 0,
        shotXg: 0,
      };
      byPlayer.set(ev.player, entry);
    }

    entry.matches.add(ev.matchId);

    if (ev.actionType === 'pass') {
      entry.passesAttempted += 1;
      if (ev.outcome === 'success') {
        entry.passesCompleted += 1;
        entry.passXt += ev.deltaXt;
        if (ev.deltaXt > 0.004) entry.progressiveActions += 1;
      } else if (ev.outcome === 'turnover') {
        entry.turnovers += 1;
        entry.counterXtConceded += ev.counterXtConceded;
      }
    } else if (ev.actionType === 'carry') {
      entry.carriesAttempted += 1;
      if (ev.outcome === 'success') {
        entry.carriesCompleted += 1;
        entry.carryXt += ev.deltaXt;
        if (ev.deltaXt > 0.004) entry.progressiveActions += 1;
      } else if (ev.outcome === 'turnover') {
        entry.turnovers += 1;
        entry.counterXtConceded += ev.counterXtConceded;
      }
    } else if (ev.actionType === 'shot') {
      entry.shots += 1;
      entry.shotXg += ev.xg;
    }
  }

  return Array.from(byPlayer.entries())
    .map(([player, d]) => {
      const matchesPlayed = Math.max(1, d.matches.size);
      const minutes = matchesPlayed * 90;
      const totalProgressiveXt = d.passXt + d.carryXt;
      const netXt = totalProgressiveXt - d.counterXtConceded;
      const xtPer90 = (totalProgressiveXt / minutes) * 90;
      const passCompletionPct =
        d.passesAttempted > 0 ? (d.passesCompleted / d.passesAttempted) * 100 : 0;

      return {
        player,
        position: d.position,
        matchesPlayed,
        minutes,
        passXt: d.passXt,
        carryXt: d.carryXt,
        totalProgressiveXt,
        counterXtConceded: d.counterXtConceded,
        netXt,
        xtPer90,
        passesAttempted: d.passesAttempted,
        passesCompleted: d.passesCompleted,
        passCompletionPct,
        carriesAttempted: d.carriesAttempted,
        carriesCompleted: d.carriesCompleted,
        progressiveActions: d.progressiveActions,
        turnovers: d.turnovers,
        shots: d.shots,
        shotXg: d.shotXg,
      };
    })
    .sort((a, b) => b.totalProgressiveXt - a.totalProgressiveXt);
}

export function getTopPressingTraps(model: XTModelResult, limit = 10): ZoneStats[] {
  const flat: ZoneStats[] = [];
  for (let r = 0; r < model.rows; r++) {
    for (let c = 0; c < model.cols; c++) {
      if (model.zones[r][c].turnovers > 0) {
        flat.push(model.zones[r][c]);
      }
    }
  }
  return flat.sort((a, b) => b.counterXtRisk - a.counterXtRisk).slice(0, limit);
}

export function summarizeDataset(
  meta: ArchetypeMeta,
  events: FootballEvent[],
  iterations = 8
): ArchetypeSummary {
  const model = solveXT(events, { iterations });
  const scored = scoreEvents(events, model);
  const players = computePlayerStats(scored);

  let totalPassXt = 0;
  let totalCarryXt = 0;
  let totalCounterXtConceded = 0;
  let passesAttempted = 0;
  let passesCompleted = 0;
  let totalShots = 0;
  let totalXg = 0;

  for (const ev of scored) {
    if (ev.actionType === 'pass') {
      passesAttempted += 1;
      if (ev.outcome === 'success') {
        passesCompleted += 1;
        totalPassXt += ev.deltaXt;
      } else if (ev.outcome === 'turnover') {
        totalCounterXtConceded += ev.counterXtConceded;
      }
    } else if (ev.actionType === 'carry') {
      if (ev.outcome === 'success') {
        totalCarryXt += ev.deltaXt;
      } else if (ev.outcome === 'turnover') {
        totalCounterXtConceded += ev.counterXtConceded;
      }
    } else if (ev.actionType === 'shot') {
      totalShots += 1;
      totalXg += ev.xg;
    }
  }

  const totalProgressiveXt = totalPassXt + totalCarryXt;
  const posPass = Math.max(0, totalPassXt);
  const posCarry = Math.max(0, totalCarryXt);
  const splitDenom = posPass + posCarry || 1;

  return {
    id: meta.id,
    name: meta.name,
    shortName: meta.shortName,
    clubName: meta.clubName,
    formation: meta.formation,
    tagline: meta.tagline,
    totalEvents: events.length,
    matches: meta.matches,
    totalPassXt,
    totalCarryXt,
    totalProgressiveXt,
    totalCounterXtConceded,
    netXt: totalProgressiveXt - totalCounterXtConceded,
    passSharePct: (posPass / splitDenom) * 100,
    carrySharePct: (posCarry / splitDenom) * 100,
    passCompletionPct: passesAttempted > 0 ? (passesCompleted / passesAttempted) * 100 : 0,
    totalShots,
    totalXg,
    avgXgPerShot: totalShots > 0 ? totalXg / totalShots : 0,
    highestZoneXt: model.highestZone.xt,
    highestZoneLabel: model.highestZone.label,
    finalResidual: model.finalResidual,
    topPlayerName: players[0]?.player ?? '-',
    topPlayerXt: players[0]?.totalProgressiveXt ?? 0,
  };
}

export function computeArchetypeBenchmarks(iterations = 8): ArchetypeSummary[] {
  return ARCHETYPE_METAS.map((meta) =>
    summarizeDataset(meta, getArchetypeEvents(meta.id), iterations)
  );
}
