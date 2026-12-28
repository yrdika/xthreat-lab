export type Position = 'GK' | 'CB' | 'FB' | 'DM' | 'CM' | 'AM' | 'W' | 'ST';

export type ActionType = 'pass' | 'carry' | 'shot';

export type Outcome = 'success' | 'turnover' | 'goal' | 'miss';

export interface FootballEvent {
  id: string;
  matchId: string;
  minute: number;
  player: string;
  position: Position;
  actionType: ActionType;
  startX: number; // 0..120 (left-to-right attacking)
  startY: number; // 0..80 (top-to-bottom)
  endX: number;
  endY: number;
  outcome: Outcome;
  xg: number; // >0 for shots, 0 for passes/carries
}

export type TacticalArchetypeId =
  | 'high-press-433'
  | 'possession-325'
  | 'low-block-532'
  | 'custom';

export interface ArchetypeMeta {
  id: Exclude<TacticalArchetypeId, 'custom'>;
  name: string;
  shortName: string;
  clubName: string;
  formation: string;
  accentColor: string;
  tagline: string;
  description: string;
  matches: number;
}

export interface ZoneTransition {
  toCol: number;
  toRow: number;
  count: number;
  prob: number;
  destXt: number;
}

export interface ZoneStats {
  col: number;
  row: number;
  zoneLabel: string; // e.g. "C11-R4"
  totalActions: number;
  shots: number;
  moves: number;
  successfulMoves: number;
  turnovers: number;
  xgSum: number;
  s: number; // shot probability
  g: number; // conversion / xG per shot
  m: number; // move probability (1 - s)
  xt: number; // converged Expected Threat
  flippedOpponentXt: number; // opponent xT if possession is lost here
  counterXtRisk: number; // total counter-xT conceded from turnovers in this zone
  pressingTrapIndex: number; // normalized 0..100 danger index for pressing traps
  topTransitions: ZoneTransition[];
}

export interface IterationLog {
  iteration: number;
  maxResidual: number;
  totalGridXt: number;
  maxZoneXt: number;
}

export interface XTModelResult {
  cols: number;
  rows: number;
  iterations: number;
  grid: number[][]; // [row][col]
  zones: ZoneStats[][]; // [row][col]
  history: IterationLog[];
  finalResidual: number;
  highestZone: { col: number; row: number; xt: number; label: string };
}

export interface ScoredEvent extends FootballEvent {
  startCol: number;
  startRow: number;
  endCol: number;
  endRow: number;
  startXt: number;
  endXt: number;
  deltaXt: number; // endXt - startXt for successful pass/carry, 0 otherwise
  counterXtConceded: number; // flipped-pitch opponent xT on turnover, 0 otherwise
}

export interface PlayerStats {
  player: string;
  position: Position;
  matchesPlayed: number;
  minutes: number;
  passXt: number;
  carryXt: number;
  totalProgressiveXt: number;
  counterXtConceded: number;
  netXt: number;
  xtPer90: number;
  passesAttempted: number;
  passesCompleted: number;
  passCompletionPct: number;
  carriesAttempted: number;
  carriesCompleted: number;
  progressiveActions: number;
  turnovers: number;
  shots: number;
  shotXg: number;
}

export interface ArchetypeSummary {
  id: Exclude<TacticalArchetypeId, 'custom'>;
  name: string;
  shortName: string;
  clubName: string;
  formation: string;
  tagline: string;
  totalEvents: number;
  matches: number;
  totalPassXt: number;
  totalCarryXt: number;
  totalProgressiveXt: number;
  totalCounterXtConceded: number;
  netXt: number;
  passSharePct: number;
  carrySharePct: number;
  passCompletionPct: number;
  totalShots: number;
  totalXg: number;
  avgXgPerShot: number;
  highestZoneXt: number;
  highestZoneLabel: string;
  finalResidual: number;
  topPlayerName: string;
  topPlayerXt: number;
}
