import {
  FootballEvent,
  IterationLog,
  XTModelResult,
  ZoneStats,
  ZoneTransition,
} from './types';

export const PITCH_LENGTH = 120;
export const PITCH_WIDTH = 80;
export const GRID_COLS = 12;
export const GRID_ROWS = 8;

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function coordToZone(x: number, y: number): { col: number; row: number } {
  const cx = clamp(x, 0, PITCH_LENGTH - 0.0001);
  const cy = clamp(y, 0, PITCH_WIDTH - 0.0001);
  const col = clamp(Math.floor((cx / PITCH_LENGTH) * GRID_COLS), 0, GRID_COLS - 1);
  const row = clamp(Math.floor((cy / PITCH_WIDTH) * GRID_ROWS), 0, GRID_ROWS - 1);
  return { col, row };
}

export function zoneCenter(col: number, row: number): { x: number; y: number } {
  return {
    x: (col + 0.5) * (PITCH_LENGTH / GRID_COLS),
    y: (row + 0.5) * (PITCH_WIDTH / GRID_ROWS),
  };
}

export function getZoneLabel(col: number, row: number): string {
  return `C${col + 1}-R${row + 1}`;
}

export function getZoneTacticalName(col: number, row: number): string {
  const lane =
    row === 0
      ? 'Left Wing'
      : row === 1 || row === 2
        ? 'Left Half-Space'
        : row === 3 || row === 4
          ? 'Central Corridor'
          : row === 5 || row === 6
            ? 'Right Half-Space'
            : 'Right Wing';

  if (col === 11 && (row === 3 || row === 4)) return 'Opponent 6-Yard Box';
  if (col >= 10 && row >= 2 && row <= 5) return 'Opponent Penalty Area';
  if (col === 9 && (row === 3 || row === 4)) return 'Zone 14 (Edge of Box)';
  if (col <= 1 && row >= 2 && row <= 5) return 'Own Penalty Area';
  if (col <= 3) return `Build-Up Third · ${lane}`;
  if (col <= 7) return `Middle Third · ${lane}`;
  return `Final Third · ${lane}`;
}

/**
 * Geometric priors for sparse zones using distance & angle to the opponent goal (120, 40).
 * Keeps small custom CSV datasets smooth and monotonically sensible.
 */
function geometricPriors(col: number, row: number): { sPrior: number; gPrior: number } {
  const { x, y } = zoneCenter(col, row);
  const dx = PITCH_LENGTH - x;
  const dy = Math.abs(y - PITCH_WIDTH / 2);
  const dist = Math.hypot(dx, dy);

  // Shot probability prior decays sharply with distance from goal
  const sPrior =
    col < 7
      ? 0.001
      : clamp(0.55 * Math.exp(-dist / 16) * (dx < 25 && dy < 22 ? 1.15 : 0.65), 0.002, 0.58);

  // Expected goal per shot prior based on distance and central angle
  const angleFactor = clamp(1 - dy / 42, 0.2, 1);
  const gPrior = clamp(0.42 * Math.exp(-dist / 20) * angleFactor, 0.012, 0.42);

  return { sPrior, gPrior };
}

export interface SolveXTOptions {
  iterations?: number;
  alphaS?: number;
  alphaG?: number;
  alphaMove?: number;
  /** Continuation discount per move (0.85 default reflects possession decay / non-shot interruptions). */
  gamma?: number;
}

/**
 * Solves the 12x8 Markov-chain Expected Threat (xT) Bellman fixed-point equation:
 *   xT^(k+1)(x,y) = s(x,y)*g(x,y) + m(x,y) * gamma * sum_{z,w} T((x,y)->(z,w)) * xT^(k)(z,w)
 */
export function solveXT(
  events: FootballEvent[],
  options: SolveXTOptions = {}
): XTModelResult {
  const iterations = clamp(Math.round(options.iterations ?? 8), 1, 20);
  const alphaS = options.alphaS ?? 4;
  const alphaG = options.alphaG ?? 2;
  const alphaMove = options.alphaMove ?? 3;
  const gamma = options.gamma ?? 0.52;

  const shots = Array.from({ length: GRID_ROWS }, () => new Array<number>(GRID_COLS).fill(0));
  const xgSum = Array.from({ length: GRID_ROWS }, () => new Array<number>(GRID_COLS).fill(0));
  const moves = Array.from({ length: GRID_ROWS }, () => new Array<number>(GRID_COLS).fill(0));
  const succMoves = Array.from({ length: GRID_ROWS }, () => new Array<number>(GRID_COLS).fill(0));
  const turnovers = Array.from({ length: GRID_ROWS }, () => new Array<number>(GRID_COLS).fill(0));

  // Transition counts: transitions[r][c] -> Map<destIdx, count>
  const transitions: Map<number, number>[][] = Array.from({ length: GRID_ROWS }, () =>
    Array.from({ length: GRID_COLS }, () => new Map<number, number>())
  );

  for (const ev of events) {
    const start = coordToZone(ev.startX, ev.startY);
    if (ev.actionType === 'shot') {
      shots[start.row][start.col] += 1;
      const evXg = ev.xg > 0 ? ev.xg : ev.outcome === 'goal' ? 0.35 : 0.08;
      xgSum[start.row][start.col] += evXg;
    } else {
      moves[start.row][start.col] += 1;
      if (ev.outcome === 'success') {
        succMoves[start.row][start.col] += 1;
        const end = coordToZone(ev.endX, ev.endY);
        const destIdx = end.row * GRID_COLS + end.col;
        const map = transitions[start.row][start.col];
        map.set(destIdx, (map.get(destIdx) ?? 0) + 1);
      } else if (ev.outcome === 'turnover') {
        const lossZone = coordToZone(ev.endX, ev.endY);
        turnovers[lossZone.row][lossZone.col] += 1;
      }
    }
  }

  // Empirical probabilities with Laplace/Dirichlet smoothing
  const sMat = Array.from({ length: GRID_ROWS }, () => new Array<number>(GRID_COLS).fill(0));
  const gMat = Array.from({ length: GRID_ROWS }, () => new Array<number>(GRID_COLS).fill(0));
  const mMat = Array.from({ length: GRID_ROWS }, () => new Array<number>(GRID_COLS).fill(0));
  const tProb: Map<number, number>[][] = Array.from({ length: GRID_ROWS }, () =>
    Array.from({ length: GRID_COLS }, () => new Map<number, number>())
  );

  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      const { sPrior, gPrior } = geometricPriors(c, r);
      const total = shots[r][c] + moves[r][c];
      const s = (shots[r][c] + alphaS * sPrior) / (total + alphaS);
      const g = (xgSum[r][c] + alphaG * gPrior) / (shots[r][c] + alphaG);
      sMat[r][c] = s;
      gMat[r][c] = g;
      mMat[r][c] = 1 - s;

      const denom = moves[r][c] + alphaMove;
      const map = transitions[r][c];
      if (denom > 0) {
        for (const [destIdx, count] of map.entries()) {
          tProb[r][c].set(destIdx, count / denom);
        }
      }
    }
  }

  // Iterative Bellman fixed-point solver
  let grid = Array.from({ length: GRID_ROWS }, () => new Array<number>(GRID_COLS).fill(0));
  const history: IterationLog[] = [];

  for (let iter = 1; iter <= iterations; iter++) {
    const nextGrid = Array.from({ length: GRID_ROWS }, () => new Array<number>(GRID_COLS).fill(0));
    let maxResidual = 0;
    let totalGridXt = 0;
    let maxZoneXt = 0;

    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        let moveValue = 0;
        for (const [destIdx, prob] of tProb[r][c].entries()) {
          const dr = Math.floor(destIdx / GRID_COLS);
          const dc = destIdx % GRID_COLS;
          moveValue += prob * grid[dr][dc];
        }
        const val = sMat[r][c] * gMat[r][c] + mMat[r][c] * gamma * moveValue;
        nextGrid[r][c] = val;
        const diff = Math.abs(val - grid[r][c]);
        if (diff > maxResidual) maxResidual = diff;
        totalGridXt += val;
        if (val > maxZoneXt) maxZoneXt = val;
      }
    }

    grid = nextGrid;
    history.push({
      iteration: iter,
      maxResidual,
      totalGridXt,
      maxZoneXt,
    });
  }

  // Compute pressing-trap vulnerability (turnovers * flipped-pitch opponent xT)
  let maxRawTrap = 0;
  const rawTrap = Array.from({ length: GRID_ROWS }, () => new Array<number>(GRID_COLS).fill(0));

  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      const oppRow = GRID_ROWS - 1 - r;
      const oppCol = GRID_COLS - 1 - c;
      const oppXt = grid[oppRow][oppCol];
      const risk = turnovers[r][c] * oppXt;
      rawTrap[r][c] = risk;
      if (risk > maxRawTrap) maxRawTrap = risk;
    }
  }

  let highestZone = { col: 0, row: 0, xt: -1, label: 'C1-R1' };
  const zones: ZoneStats[][] = Array.from({ length: GRID_ROWS }, (_, r) =>
    Array.from({ length: GRID_COLS }, (_, c) => {
      const xt = grid[r][c];
      const label = getZoneLabel(c, r);
      if (xt > highestZone.xt) {
        highestZone = { col: c, row: r, xt, label };
      }

      const oppRow = GRID_ROWS - 1 - r;
      const oppCol = GRID_COLS - 1 - c;
      const flippedOpponentXt = grid[oppRow][oppCol];

      const topTransitions: ZoneTransition[] = Array.from(tProb[r][c].entries())
        .map(([destIdx, prob]) => {
          const toRow = Math.floor(destIdx / GRID_COLS);
          const toCol = destIdx % GRID_COLS;
          return {
            toCol,
            toRow,
            count: transitions[r][c].get(destIdx) ?? 0,
            prob,
            destXt: grid[toRow][toCol],
          };
        })
        .filter((t) => !(t.toCol === c && t.toRow === r))
        .sort((a, b) => b.prob * b.destXt - a.prob * a.destXt)
        .slice(0, 5);

      return {
        col: c,
        row: r,
        zoneLabel: label,
        totalActions: shots[r][c] + moves[r][c],
        shots: shots[r][c],
        moves: moves[r][c],
        successfulMoves: succMoves[r][c],
        turnovers: turnovers[r][c],
        xgSum: xgSum[r][c],
        s: sMat[r][c],
        g: gMat[r][c],
        m: mMat[r][c],
        xt,
        flippedOpponentXt,
        counterXtRisk: rawTrap[r][c],
        pressingTrapIndex: maxRawTrap > 0 ? (rawTrap[r][c] / maxRawTrap) * 100 : 0,
        topTransitions,
      };
    })
  );

  return {
    cols: GRID_COLS,
    rows: GRID_ROWS,
    iterations,
    grid,
    zones,
    history,
    finalResidual: history[history.length - 1]?.maxResidual ?? 0,
    highestZone,
  };
}
