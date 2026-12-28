import { ActionType, FootballEvent, Outcome, Position } from './types';
import { PITCH_LENGTH, PITCH_WIDTH } from './xtSolver';

const VALID_POSITIONS = new Set<Position>(['GK', 'CB', 'FB', 'DM', 'CM', 'AM', 'W', 'ST']);
const VALID_ACTIONS = new Set<ActionType>(['pass', 'carry', 'shot']);
const VALID_OUTCOMES = new Set<Outcome>(['success', 'turnover', 'goal', 'miss']);

const REQUIRED_HEADERS = [
  'player',
  'position',
  'action_type',
  'start_x',
  'start_y',
  'end_x',
  'end_y',
  'outcome',
  'xg',
] as const;

export interface CsvParseResult {
  events: FootballEvent[];
  errors: string[];
  rowCount: number;
}

function splitCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

export function parseEventCsv(csvText: string): CsvParseResult {
  const trimmed = csvText.trim();
  if (!trimmed) {
    return { events: [], errors: ['CSV file is empty.'], rowCount: 0 };
  }

  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    return {
      events: [],
      errors: ['CSV must contain a header row and at least one event row.'],
      rowCount: 0,
    };
  }

  const rawHeaders = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const headerIndex = new Map<string, number>();
  rawHeaders.forEach((h, idx) => headerIndex.set(h, idx));

  const missingHeaders = REQUIRED_HEADERS.filter((req) => !headerIndex.has(req));
  if (missingHeaders.length > 0) {
    return {
      events: [],
      errors: [`Missing required column(s): ${missingHeaders.join(', ')}`],
      rowCount: 0,
    };
  }

  const events: FootballEvent[] = [];
  const errors: string[] = [];

  for (let i = 1; i < lines.length; i++) {
    const rowNum = i + 1;
    const cols = splitCsvLine(lines[i]);
    if (cols.length < REQUIRED_HEADERS.length) {
      errors.push(`Row ${rowNum}: expected at least ${REQUIRED_HEADERS.length} columns, got ${cols.length}.`);
      continue;
    }

    const get = (key: string) => cols[headerIndex.get(key)!] ?? '';
    const player = get('player');
    const positionRaw = get('position').toUpperCase() as Position;
    const actionRaw = get('action_type').toLowerCase() as ActionType;
    const outcomeRaw = get('outcome').toLowerCase() as Outcome;

    const startX = Number(get('start_x'));
    const startY = Number(get('start_y'));
    const endX = Number(get('end_x'));
    const endY = Number(get('end_y'));
    const xgRaw = get('xg');
    const xg = xgRaw === '' ? 0 : Number(xgRaw);

    if (!player) {
      errors.push(`Row ${rowNum}: player name is required.`);
      continue;
    }
    if (!VALID_POSITIONS.has(positionRaw)) {
      errors.push(`Row ${rowNum}: invalid position "${positionRaw}". Use GK/CB/FB/DM/CM/AM/W/ST.`);
      continue;
    }
    if (!VALID_ACTIONS.has(actionRaw)) {
      errors.push(`Row ${rowNum}: invalid action_type "${actionRaw}". Use pass/carry/shot.`);
      continue;
    }
    if (!VALID_OUTCOMES.has(outcomeRaw)) {
      errors.push(`Row ${rowNum}: invalid outcome "${outcomeRaw}". Use success/turnover/goal/miss.`);
      continue;
    }
    if (
      !Number.isFinite(startX) ||
      !Number.isFinite(startY) ||
      !Number.isFinite(endX) ||
      !Number.isFinite(endY) ||
      startX < 0 ||
      startX > PITCH_LENGTH ||
      endX < 0 ||
      endX > PITCH_LENGTH ||
      startY < 0 ||
      startY > PITCH_WIDTH ||
      endY < 0 ||
      endY > PITCH_WIDTH
    ) {
      errors.push(`Row ${rowNum}: coordinates out of bounds (x must be 0..120, y must be 0..80).`);
      continue;
    }
    if (!Number.isFinite(xg) || xg < 0 || xg > 1) {
      errors.push(`Row ${rowNum}: xg must be between 0 and 1.`);
      continue;
    }

    events.push({
      id: `custom-${i}`,
      matchId: 'custom-M1',
      minute: Math.min(90, Math.max(1, Math.round((i / lines.length) * 90))),
      player,
      position: positionRaw,
      actionType: actionRaw,
      startX,
      startY,
      endX,
      endY,
      outcome: outcomeRaw,
      xg: actionRaw === 'shot' ? xg : 0,
    });
  }

  return {
    events,
    errors,
    rowCount: lines.length - 1,
  };
}

export function generateSampleCsv(): string {
  const rows = [
    'player,position,action_type,start_x,start_y,end_x,end_y,outcome,xg',
    'R. Hernand,DM,pass,58,40,78,28,success,0',
    'P. Fodeno,AM,carry,78,28,94,24,success,0',
    'P. Fodeno,AM,pass,94,24,108,36,success,0',
    'E. Haalund,ST,shot,108,36,120,39,goal,0.42',
    'K. De Bruyner,AM,pass,86,54,105,46,success,0',
    'S. Savinhor,W,carry,82,68,102,64,success,0',
    'S. Savinhor,W,pass,102,64,109,42,success,0',
    'E. Haalund,ST,shot,109,42,120,41,miss,0.38',
    'R. Diash,CB,pass,32,38,54,42,success,0',
    'J. Gvardiolo,CB,pass,24,18,40,26,turnover,0',
    'B. Silvano,CM,carry,66,56,84,52,success,0',
    'K. De Bruyner,AM,shot,96,46,120,40,miss,0.14',
    'J. Dokun,W,carry,76,12,98,16,success,0',
    'J. Dokun,W,pass,98,16,106,34,success,0',
    'M. Akanjio,CB,pass,30,60,44,58,turnover,0',
  ];
  return rows.join('\n') + '\n';
}
