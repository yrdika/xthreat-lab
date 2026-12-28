import { ArchetypeMeta, FootballEvent, Position } from './types';
import { clamp, PITCH_LENGTH, PITCH_WIDTH } from './xtSolver';

export const ARCHETYPE_METAS: ArchetypeMeta[] = [
  {
    id: 'high-press-433',
    name: 'High-Press 4-3-3 (Gegenpress)',
    shortName: 'High-Press 4-3-3',
    clubName: 'FC NordPress',
    formation: '4-3-3',
    accentColor: '#10b981',
    tagline: 'High midfield recoveries & vertical half-space raids',
    description:
      'Aggressive counter-pressing triggers in the middle third, rapid vertical passes into attacking half-spaces, and elevated build-up turnover exposure.',
    matches: 5,
  },
  {
    id: 'possession-325',
    name: 'Possession 3-2-5 (Positional Play)',
    shortName: 'Possession 3-2-5',
    clubName: 'Club Meridien',
    formation: '3-2-5',
    accentColor: '#38bdf8',
    tagline: 'Patient Zone-14 circulation & half-space cutbacks',
    description:
      'High pass completion through a 3-2 rest-defense base, systematic Zone-14 entries, and cutbacks from the byline generating the highest cumulative Pass xT.',
    matches: 5,
  },
  {
    id: 'low-block-532',
    name: 'Low-Block 5-3-2 (Direct Counter)',
    shortName: 'Low-Block 5-3-2',
    clubName: 'Atletico Contre',
    formation: '5-3-2',
    accentColor: '#f59e0b',
    tagline: 'Compact defensive block & explosive carry transitions',
    description:
      'Deep defensive organization absorbing pressure, lower overall pass volume, and high-velocity ball carries plus direct long-ball spikes into open space.',
    matches: 5,
  },
];

// Deterministic Mulberry32 PRNG
function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normal(rng: () => number, mean: number, std: number): number {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return mean + z * std;
}

interface SquadPlayer {
  name: string;
  position: Position;
  baseX: number;
  baseY: number;
  weight: number;
  passSkill: number;
  carrySkill: number;
  shotSkill: number;
}

const SQUADS: Record<ArchetypeMeta['id'], SquadPlayer[]> = {
  'high-press-433': [
    { name: 'L. Lindqvist', position: 'GK', baseX: 11, baseY: 40, weight: 0.45, passSkill: 0.84, carrySkill: 0.4, shotSkill: 0 },
    { name: 'M. Van Dijkman', position: 'CB', baseX: 34, baseY: 28, weight: 0.85, passSkill: 0.85, carrySkill: 0.72, shotSkill: 0.2 },
    { name: 'K. Konateh', position: 'CB', baseX: 36, baseY: 52, weight: 0.82, passSkill: 0.82, carrySkill: 0.76, shotSkill: 0.2 },
    { name: 'T. Arnhold', position: 'FB', baseX: 62, baseY: 70, weight: 1.15, passSkill: 0.81, carrySkill: 0.84, shotSkill: 0.4 },
    { name: 'A. Roberson', position: 'FB', baseX: 60, baseY: 10, weight: 1.05, passSkill: 0.80, carrySkill: 0.85, shotSkill: 0.35 },
    { name: 'F. Fabinhoz', position: 'DM', baseX: 54, baseY: 40, weight: 1.15, passSkill: 0.84, carrySkill: 0.76, shotSkill: 0.3 },
    { name: 'D. Szobolai', position: 'CM', baseX: 74, baseY: 26, weight: 1.25, passSkill: 0.82, carrySkill: 0.88, shotSkill: 0.75 },
    { name: 'A. MacAlister', position: 'CM', baseX: 72, baseY: 54, weight: 1.20, passSkill: 0.85, carrySkill: 0.84, shotSkill: 0.65 },
    { name: 'J. Brandtner', position: 'AM', baseX: 84, baseY: 40, weight: 0.95, passSkill: 0.81, carrySkill: 0.86, shotSkill: 0.80 },
    { name: 'M. Salahi', position: 'W', baseX: 94, baseY: 64, weight: 1.30, passSkill: 0.78, carrySkill: 0.91, shotSkill: 1.15 },
    { name: 'L. Diazo', position: 'W', baseX: 92, baseY: 16, weight: 1.22, passSkill: 0.77, carrySkill: 0.93, shotSkill: 0.95 },
    { name: 'D. Nuneza', position: 'ST', baseX: 103, baseY: 40, weight: 1.05, passSkill: 0.72, carrySkill: 0.85, shotSkill: 1.25 },
    { name: 'C. Gakpon', position: 'W', baseX: 88, baseY: 22, weight: 0.55, passSkill: 0.79, carrySkill: 0.86, shotSkill: 0.85 },
    { name: 'R. Gravenberk', position: 'CM', baseX: 66, baseY: 44, weight: 0.65, passSkill: 0.84, carrySkill: 0.89, shotSkill: 0.45 },
    { name: 'I. Tsimikaz', position: 'FB', baseX: 58, baseY: 12, weight: 0.45, passSkill: 0.80, carrySkill: 0.81, shotSkill: 0.25 },
  ],
  'possession-325': [
    { name: 'E. Morais', position: 'GK', baseX: 14, baseY: 40, weight: 0.55, passSkill: 0.91, carrySkill: 0.5, shotSkill: 0 },
    { name: 'R. Diash', position: 'CB', baseX: 38, baseY: 40, weight: 0.95, passSkill: 0.92, carrySkill: 0.78, shotSkill: 0.15 },
    { name: 'J. Gvardiolo', position: 'CB', baseX: 46, baseY: 18, weight: 1.00, passSkill: 0.90, carrySkill: 0.86, shotSkill: 0.35 },
    { name: 'M. Akanjio', position: 'CB', baseX: 44, baseY: 62, weight: 0.95, passSkill: 0.91, carrySkill: 0.82, shotSkill: 0.2 },
    { name: 'R. Hernand', position: 'DM', baseX: 64, baseY: 40, weight: 1.40, passSkill: 0.93, carrySkill: 0.86, shotSkill: 0.65 },
    { name: 'J. Stoness', position: 'DM', baseX: 60, baseY: 50, weight: 1.05, passSkill: 0.92, carrySkill: 0.84, shotSkill: 0.3 },
    { name: 'K. De Bruyner', position: 'AM', baseX: 88, baseY: 52, weight: 1.45, passSkill: 0.87, carrySkill: 0.88, shotSkill: 1.05 },
    { name: 'P. Fodeno', position: 'AM', baseX: 88, baseY: 28, weight: 1.35, passSkill: 0.88, carrySkill: 0.91, shotSkill: 1.05 },
    { name: 'B. Silvano', position: 'CM', baseX: 80, baseY: 60, weight: 1.25, passSkill: 0.91, carrySkill: 0.90, shotSkill: 0.65 },
    { name: 'J. Dokun', position: 'W', baseX: 95, baseY: 11, weight: 1.10, passSkill: 0.81, carrySkill: 0.94, shotSkill: 0.75 },
    { name: 'S. Savinhor', position: 'W', baseX: 95, baseY: 69, weight: 1.10, passSkill: 0.83, carrySkill: 0.91, shotSkill: 0.75 },
    { name: 'E. Haalund', position: 'ST', baseX: 106, baseY: 40, weight: 1.00, passSkill: 0.78, carrySkill: 0.84, shotSkill: 1.40 },
    { name: 'M. Kovacik', position: 'CM', baseX: 70, baseY: 32, weight: 0.65, passSkill: 0.92, carrySkill: 0.90, shotSkill: 0.35 },
    { name: 'J. Grealisho', position: 'W', baseX: 86, baseY: 14, weight: 0.55, passSkill: 0.88, carrySkill: 0.90, shotSkill: 0.45 },
    { name: 'I. Gundogano', position: 'CM', baseX: 82, baseY: 40, weight: 0.65, passSkill: 0.90, carrySkill: 0.84, shotSkill: 0.75 },
  ],
  'low-block-532': [
    { name: 'J. Oblakovic', position: 'GK', baseX: 9, baseY: 40, weight: 0.50, passSkill: 0.76, carrySkill: 0.35, shotSkill: 0 },
    { name: 'J. Gimenezo', position: 'CB', baseX: 24, baseY: 40, weight: 0.85, passSkill: 0.81, carrySkill: 0.72, shotSkill: 0.25 },
    { name: 'R. LeNormand', position: 'CB', baseX: 26, baseY: 25, weight: 0.80, passSkill: 0.82, carrySkill: 0.74, shotSkill: 0.2 },
    { name: 'M. Hermosor', position: 'CB', baseX: 28, baseY: 55, weight: 0.82, passSkill: 0.80, carrySkill: 0.78, shotSkill: 0.2 },
    { name: 'N. Molinaz', position: 'FB', baseX: 52, baseY: 70, weight: 1.20, passSkill: 0.77, carrySkill: 0.92, shotSkill: 0.55 },
    { name: 'S. Linor', position: 'FB', baseX: 54, baseY: 10, weight: 1.25, passSkill: 0.78, carrySkill: 0.94, shotSkill: 0.65 },
    { name: 'K. Koker', position: 'DM', baseX: 44, baseY: 40, weight: 1.15, passSkill: 0.85, carrySkill: 0.78, shotSkill: 0.3 },
    { name: 'R. De Paulo', position: 'CM', baseX: 58, baseY: 52, weight: 1.20, passSkill: 0.81, carrySkill: 0.89, shotSkill: 0.55 },
    { name: 'M. Llorentez', position: 'CM', baseX: 64, baseY: 62, weight: 1.25, passSkill: 0.79, carrySkill: 0.95, shotSkill: 0.75 },
    { name: 'P. Barrioz', position: 'CM', baseX: 54, baseY: 28, weight: 0.95, passSkill: 0.83, carrySkill: 0.87, shotSkill: 0.45 },
    { name: 'A. Griezmanno', position: 'AM', baseX: 82, baseY: 44, weight: 1.35, passSkill: 0.84, carrySkill: 0.91, shotSkill: 1.10 },
    { name: 'J. Alvarezo', position: 'ST', baseX: 96, baseY: 36, weight: 1.30, passSkill: 0.77, carrySkill: 0.93, shotSkill: 1.20 },
    { name: 'A. Sorlotho', position: 'ST', baseX: 100, baseY: 46, weight: 0.70, passSkill: 0.73, carrySkill: 0.85, shotSkill: 1.15 },
    { name: 'C. Gallaghern', position: 'CM', baseX: 56, baseY: 34, weight: 0.65, passSkill: 0.80, carrySkill: 0.88, shotSkill: 0.5 },
    { name: 'A. Correan', position: 'W', baseX: 86, baseY: 60, weight: 0.60, passSkill: 0.78, carrySkill: 0.92, shotSkill: 0.85 },
  ],
};

function pickWeighted<T extends { weight: number }>(items: T[], rng: () => number): T {
  const total = items.reduce((acc, i) => acc + i.weight, 0);
  let r = rng() * total;
  for (const item of items) {
    r -= item.weight;
    if (r <= 0) return item;
  }
  return items[items.length - 1];
}

function estimateShotXg(x: number, y: number, shotSkill: number, rng: () => number): number {
  const dx = Math.max(1, PITCH_LENGTH - x);
  const dy = Math.abs(y - PITCH_WIDTH / 2);
  const dist = Math.hypot(dx, dy);
  const angleFactor = clamp(1 - dy / 34, 0.18, 1);
  const base = 0.58 * Math.exp(-dist / 14.5) * angleFactor * (0.85 + 0.18 * shotSkill);
  const jitter = normal(rng, 1, 0.12);
  return Number(clamp(base * jitter, 0.02, 0.78).toFixed(3));
}

function generateArchetypeDataset(archetype: ArchetypeMeta['id']): FootballEvent[] {
  const seedMap: Record<ArchetypeMeta['id'], number> = {
    'high-press-433': 4332026,
    'possession-325': 3252026,
    'low-block-532': 5322026,
  };
  const targetEventsPerMatch: Record<ArchetypeMeta['id'], number> = {
    'high-press-433': 420, // 2,100 total across 5 matches
    'possession-325': 470, // 2,350 total across 5 matches
    'low-block-532': 370, // 1,850 total across 5 matches
  };

  const rng = createRng(seedMap[archetype]);
  const squad = SQUADS[archetype];
  const events: FootballEvent[] = [];
  const matches = 5;
  const perMatch = targetEventsPerMatch[archetype];

  let eventCounter = 1;

  for (let m = 1; m <= matches; m++) {
    const matchId = `${archetype}-M${m}`;

    for (let i = 0; i < perMatch; i++) {
      const minute = Math.min(94, Math.max(1, Math.floor((i / perMatch) * 93) + 1));
      const player = pickWeighted(squad, rng);

      // Start coordinate around player's tactical zone
      const startX = clamp(normal(rng, player.baseX, archetype === 'low-block-532' ? 15 : 12), 2, 117.5);
      const startY = clamp(normal(rng, player.baseY, 11), 2, 78);

      // Decide action type based on zone and tactical style
      const inBox = startX >= 100 && startY >= 18 && startY <= 62;
      const inShootingRange = startX >= 88 && startY >= 14 && startY <= 66;

      let shotProb = 0;
      if (inBox) {
        shotProb = archetype === 'possession-325' ? 0.44 : archetype === 'high-press-433' ? 0.48 : 0.52;
      } else if (inShootingRange) {
        shotProb = archetype === 'high-press-433' ? 0.14 : archetype === 'possession-325' ? 0.11 : 0.15;
      } else if (startX >= 78 && startY >= 22 && startY <= 58) {
        shotProb = 0.025;
      }

      const roll = rng();
      let actionType: FootballEvent['actionType'];
      if (roll < shotProb && player.position !== 'GK') {
        actionType = 'shot';
      } else {
        const carryBase =
          archetype === 'low-block-532'
            ? 0.34
            : archetype === 'high-press-433'
              ? 0.25
              : 0.18;
        const posBoost =
          player.position === 'W' || player.position === 'FB' || player.position === 'AM'
            ? 0.08
            : player.position === 'GK'
              ? -0.22
              : 0;
        actionType = rng() < clamp(carryBase + posBoost, 0.03, 0.55) ? 'carry' : 'pass';
      }

      if (actionType === 'shot') {
        const xg = estimateShotXg(startX, startY, player.shotSkill, rng);
        const isGoal = rng() < xg;
        const endY = clamp(40 + normal(rng, 0, isGoal ? 2.8 : 7.5), 26, 54);
        events.push({
          id: `${archetype}-${eventCounter++}`,
          matchId,
          minute,
          player: player.name,
          position: player.position,
          actionType: 'shot',
          startX: Number(startX.toFixed(1)),
          startY: Number(startY.toFixed(1)),
          endX: 120,
          endY: Number(endY.toFixed(1)),
          outcome: isGoal ? 'goal' : 'miss',
          xg,
        });
        continue;
      }

      // Compute destination for pass or carry
      let dx = 0;
      let dy = 0;

      if (actionType === 'carry') {
        if (archetype === 'low-block-532') {
          // Explosive direct counter-attacking carries
          dx = normal(rng, startX < 85 ? 16.5 : 8.5, 7.5);
          dy = normal(rng, (40 - startY) * 0.18, 7.5);
        } else if (archetype === 'high-press-433') {
          // Vertical half-space drives
          dx = normal(rng, startX < 92 ? 10.5 : 6.0, 5.8);
          dy = normal(rng, (40 - startY) * 0.16, 6.8);
        } else {
          // Controlled positional carries
          dx = normal(rng, startX < 95 ? 7.5 : 5.0, 4.6);
          dy = normal(rng, (40 - startY) * 0.14, 6.0);
        }
      } else {
        // Pass
        if (archetype === 'possession-325') {
          // High-precision progressive passes, Zone-14 entries & byline cutbacks
          if (startX >= 96 && (startY <= 22 || startY >= 58)) {
            // Cutback into the box!
            dx = normal(rng, 4.5, 4.2);
            dy = (40 - startY) * (0.45 + rng() * 0.35);
          } else {
            dx = normal(rng, startX < 92 ? 10.8 : 4.2, 8.8);
            dy = normal(rng, (40 - startY) * 0.14, 13.5);
          }
        } else if (archetype === 'high-press-433') {
          // Vertical passes into half-spaces & behind defensive line
          dx = normal(rng, startX < 92 ? 13.5 : 5.5, 10.5);
          const targetHalfSpaceY = startY < 40 ? 22 : 58;
          dy = normal(rng, (targetHalfSpaceY - startY) * 0.25, 12.5);
        } else {
          // Low-block 5-3-2: direct long-ball transitions + clearances into channels
          const isLongCounter = startX < 65 && rng() < 0.38;
          if (isLongCounter) {
            dx = normal(rng, 29, 10);
            dy = normal(rng, (40 - startY) * 0.12, 16);
          } else {
            dx = normal(rng, startX < 90 ? 11.5 : 4.5, 10.0);
            dy = normal(rng, (40 - startY) * 0.16, 13.0);
          }
        }
      }

      const endX = clamp(startX + dx, 1.5, 118.5);
      const endY = clamp(startY + dy, 1.5, 78.5);

      // Success probability depends on skill, distance, progressive difficulty, and archetype risk
      const moveDist = Math.hypot(endX - startX, endY - startY);
      const isBuildUpZone = startX < 42;
      const isFinalThirdEntry = endX >= 92;

      let baseSuccess = actionType === 'pass' ? player.passSkill : player.carrySkill;
      if (archetype === 'possession-325') baseSuccess += 0.045;
      if (archetype === 'high-press-433' && isBuildUpZone) baseSuccess -= 0.065; // Aggressive build-up pressing-trap risk
      if (archetype === 'low-block-532' && moveDist > 26) baseSuccess -= 0.11;

      const distPenalty = actionType === 'pass' ? Math.max(0, moveDist - 14) * 0.0042 : Math.max(0, moveDist - 12) * 0.0055;
      const finalThirdPenalty = isFinalThirdEntry ? 0.075 : 0;
      const successProb = clamp(baseSuccess - distPenalty - finalThirdPenalty, 0.42, 0.96);

      const outcome: FootballEvent['outcome'] = rng() < successProb ? 'success' : 'turnover';

      events.push({
        id: `${archetype}-${eventCounter++}`,
        matchId,
        minute,
        player: player.name,
        position: player.position,
        actionType,
        startX: Number(startX.toFixed(1)),
        startY: Number(startY.toFixed(1)),
        endX: Number(endX.toFixed(1)),
        endY: Number(endY.toFixed(1)),
        outcome,
        xg: 0,
      });
    }
  }

  return events;
}

const DATASET_CACHE: Partial<Record<ArchetypeMeta['id'], FootballEvent[]>> = {};

export function getArchetypeEvents(archetype: ArchetypeMeta['id']): FootballEvent[] {
  if (!DATASET_CACHE[archetype]) {
    DATASET_CACHE[archetype] = generateArchetypeDataset(archetype);
  }
  return DATASET_CACHE[archetype]!;
}
