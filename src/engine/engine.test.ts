import { describe, expect, it } from 'vitest';
import { coordToZone, GRID_COLS, GRID_ROWS, solveXT } from './xtSolver';
import { ARCHETYPE_METAS, getArchetypeEvents } from './syntheticMatches';
import {
  computeArchetypeBenchmarks,
  computePlayerStats,
  getTopPressingTraps,
  scoreEvents,
} from './analytics';
import { generateSampleCsv, parseEventCsv } from './csvParser';
import { FootballEvent } from './types';

describe('xT 12x8 Markov-chain Bellman solver', () => {
  it('maps pitch coordinates accurately into 12x8 grid zones', () => {
    expect(coordToZone(0, 0)).toEqual({ col: 0, row: 0 });
    expect(coordToZone(120, 80)).toEqual({ col: 11, row: 7 });
    expect(coordToZone(60, 40)).toEqual({ col: 6, row: 4 });
    expect(coordToZone(115, 38)).toEqual({ col: 11, row: 3 });
    expect(coordToZone(-5, 99)).toEqual({ col: 0, row: 7 });
  });

  it('produces non-negative xT values with 6-yard box strictly higher than defensive third', () => {
    for (const meta of ARCHETYPE_METAS) {
      const events = getArchetypeEvents(meta.id);
      const model = solveXT(events, { iterations: 8 });

      expect(model.grid.length).toBe(GRID_ROWS);
      expect(model.grid[0].length).toBe(GRID_COLS);

      for (let r = 0; r < GRID_ROWS; r++) {
        for (let c = 0; c < GRID_COLS; c++) {
          expect(model.grid[r][c]).toBeGreaterThanOrEqual(0);
          expect(Number.isFinite(model.grid[r][c])).toBe(true);
        }
      }

      const sixYardBoxAvg = (model.grid[3][11] + model.grid[4][11]) / 2;
      const ownDefThirdAvg =
        (model.grid[3][1] + model.grid[4][1] + model.grid[3][2] + model.grid[4][2]) / 4;

      expect(sixYardBoxAvg).toBeGreaterThan(0.15);
      expect(sixYardBoxAvg).toBeGreaterThan(ownDefThirdAvg * 20);
    }
  });

  it('converges with max residual < 1e-4 within 8 iterations across all archetypes', () => {
    for (const meta of ARCHETYPE_METAS) {
      const events = getArchetypeEvents(meta.id);
      const model = solveXT(events, { iterations: 8 });

      expect(model.history).toHaveLength(8);
      expect(model.finalResidual).toBeLessThan(1e-4);
      expect(model.history[7].maxResidual).toBeLessThan(model.history[1].maxResidual);
    }
  });

  it('supports configurable Markov iterations from 1 to 10 with monotonically increasing grid sum', () => {
    const events = getArchetypeEvents('high-press-433');
    const m1 = solveXT(events, { iterations: 1 });
    const m5 = solveXT(events, { iterations: 5 });
    const m10 = solveXT(events, { iterations: 10 });

    expect(m1.history).toHaveLength(1);
    expect(m5.history).toHaveLength(5);
    expect(m10.history).toHaveLength(10);
    expect(m5.history[4].totalGridXt).toBeGreaterThan(m1.history[0].totalGridXt);
    expect(m10.finalResidual).toBeLessThan(m5.finalResidual);
  });

  it('computes exact event delta xT and flipped-pitch turnover counter-xT', () => {
    const events = getArchetypeEvents('possession-325');
    const model = solveXT(events, { iterations: 8 });

    const testPass: FootballEvent = {
      id: 't1',
      matchId: 'M1',
      minute: 12,
      player: 'Test Midfielder',
      position: 'CM',
      actionType: 'pass',
      startX: 65,
      startY: 42,
      endX: 105,
      endY: 38,
      outcome: 'success',
      xg: 0,
    };

    const testTurnover: FootballEvent = {
      id: 't2',
      matchId: 'M1',
      minute: 15,
      player: 'Test Defender',
      position: 'CB',
      actionType: 'pass',
      startX: 18,
      startY: 36,
      endX: 15,
      endY: 38,
      outcome: 'turnover',
      xg: 0,
    };

    const [scoredPass, scoredTurnover] = scoreEvents([testPass, testTurnover], model);

    expect(scoredPass.startCol).toBe(6);
    expect(scoredPass.startRow).toBe(4);
    expect(scoredPass.endCol).toBe(10);
    expect(scoredPass.endRow).toBe(3);
    expect(scoredPass.deltaXt).toBeCloseTo(
      model.grid[3][10] - model.grid[4][6],
      10
    );
    expect(scoredPass.deltaXt).toBeGreaterThan(0);
    expect(scoredPass.counterXtConceded).toBe(0);

    expect(scoredTurnover.deltaXt).toBe(0);
    expect(scoredTurnover.counterXtConceded).toBeCloseTo(
      model.grid[GRID_ROWS - 1 - 3][GRID_COLS - 1 - 1],
      10
    );
    expect(scoredTurnover.counterXtConceded).toBeGreaterThan(0.05);
  });

  it('handles sparse or empty event arrays smoothly via geometric Dirichlet priors', () => {
    const emptyModel = solveXT([], { iterations: 8 });
    expect(emptyModel.grid[3][11]).toBeGreaterThan(emptyModel.grid[3][1]);
    expect(emptyModel.finalResidual).toBeLessThan(1e-4);
  });
});

describe('Tactical archetypes & player analytics', () => {
  it('generates deterministic, reproducible datasets with 1,800-2,400 events each', () => {
    for (const meta of ARCHETYPE_METAS) {
      const a = getArchetypeEvents(meta.id);
      const b = getArchetypeEvents(meta.id);
      expect(a.length).toBeGreaterThanOrEqual(1800);
      expect(a.length).toBeLessThanOrEqual(2400);
      expect(a[0]).toEqual(b[0]);
      expect(a[a.length - 1]).toEqual(b[b.length - 1]);
    }
  });

  it('generates distinct tactical signatures across the 3 archetypes', () => {
    const benchmarks = computeArchetypeBenchmarks(8);
    expect(benchmarks).toHaveLength(3);

    const highPress = benchmarks.find((b) => b.id === 'high-press-433')!;
    const possession = benchmarks.find((b) => b.id === 'possession-325')!;
    const lowBlock = benchmarks.find((b) => b.id === 'low-block-532')!;

    expect(possession.passCompletionPct).toBeGreaterThan(highPress.passCompletionPct);
    expect(possession.passCompletionPct).toBeGreaterThan(lowBlock.passCompletionPct);
    expect(possession.totalPassXt).toBeGreaterThan(highPress.totalPassXt);
    expect(possession.totalPassXt).toBeGreaterThan(lowBlock.totalPassXt);

    expect(lowBlock.carrySharePct).toBeGreaterThan(highPress.carrySharePct);
    expect(lowBlock.carrySharePct).toBeGreaterThan(possession.carrySharePct);
  });

  it('ranks pressing-trap vulnerability zones in descending risk order', () => {
    const model = solveXT(getArchetypeEvents('low-block-532'), { iterations: 8 });
    const traps = getTopPressingTraps(model, 6);
    expect(traps.length).toBe(6);
    expect(traps[0].pressingTrapIndex).toBeCloseTo(100, 5);
    for (let i = 1; i < traps.length; i++) {
      expect(traps[i - 1].counterXtRisk).toBeGreaterThanOrEqual(traps[i].counterXtRisk);
    }
  });

  it('aggregates player leaderboard metrics accurately', () => {
    const events = getArchetypeEvents('high-press-433');
    const model = solveXT(events, { iterations: 8 });
    const scored = scoreEvents(events, model);
    const players = computePlayerStats(scored);

    expect(players.length).toBe(15);
    for (const p of players) {
      expect(p.totalProgressiveXt).toBeCloseTo(p.passXt + p.carryXt, 8);
      expect(p.netXt).toBeCloseTo(p.totalProgressiveXt - p.counterXtConceded, 8);
      expect(p.xtPer90).toBeCloseTo((p.totalProgressiveXt / p.minutes) * 90, 8);
    }
  });
});

describe('Custom CSV event-log parser', () => {
  it('parses the built-in sample CSV cleanly with zero errors', () => {
    const sample = generateSampleCsv();
    const res = parseEventCsv(sample);

    expect(res.errors).toHaveLength(0);
    expect(res.events.length).toBe(15);
    expect(res.events[0].player).toBe('R. Hernand');
    expect(res.events[3].actionType).toBe('shot');
    expect(res.events[3].xg).toBe(0.42);
  });

  it('gracefully rejects empty input, missing headers, and malformed rows', () => {
    expect(parseEventCsv('').errors[0]).toContain('empty');

    const missingCols = parseEventCsv('player,position\nAlice,CM');
    expect(missingCols.events).toHaveLength(0);
    expect(missingCols.errors[0]).toContain('Missing required column');

    const badRows = parseEventCsv(
      [
        'player,position,action_type,start_x,start_y,end_x,end_y,outcome,xg',
        'Good Player,CM,pass,50,40,70,35,success,0',
        'Bad Pos,XX,pass,50,40,70,35,success,0',
        'Out Of Bounds,ST,shot,140,40,120,40,miss,0.2',
        'Bad Action,W,dribble,50,40,70,35,success,0',
        'Bad XG,ST,shot,105,40,120,40,goal,1.5',
      ].join('\n')
    );

    expect(badRows.events).toHaveLength(1);
    expect(badRows.events[0].player).toBe('Good Player');
    expect(badRows.errors).toHaveLength(4);
  });
});
