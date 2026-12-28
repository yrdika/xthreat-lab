import React, { useMemo, useState } from 'react';
import { ScoredEvent, XTModelResult } from '../engine/types';
import {
  getZoneTacticalName,
  GRID_COLS,
  GRID_ROWS,
  PITCH_LENGTH,
  PITCH_WIDTH,
  zoneCenter,
} from '../engine/xtSolver';

export interface PitchLayers {
  heatmap: boolean;
  actions: boolean;
  traps: boolean;
  shots: boolean;
}

interface PitchHeatmapProps {
  model: XTModelResult;
  scoredEvents: ScoredEvent[];
  selectedZone: { col: number; row: number };
  onSelectZone: (col: number, row: number) => void;
  layers: PitchLayers;
  actionFilter: 'all' | 'pass' | 'carry';
}

const SVG_W = 1200;
const SVG_H = 800;
const SCALE_X = SVG_W / PITCH_LENGTH;
const SCALE_Y = SVG_H / PITCH_WIDTH;

function xtToColor(xt: number, maxXt: number): string {
  const norm = maxXt > 0 ? Math.min(1, Math.max(0, xt / maxXt)) : 0;
  // Power curve highlights midfield & half-space gradients cleanly
  const t = Math.pow(norm, 0.52);

  if (t < 0.35) {
    // Deep slate-emerald -> vibrant emerald
    const k = t / 0.35;
    const r = Math.round(10 + k * 6);
    const g = Math.round(35 + k * 115);
    const b = Math.round(38 + k * 68);
    return `rgba(${r}, ${g}, ${b}, ${0.28 + k * 0.42})`;
  } else if (t < 0.72) {
    // Emerald -> warm amber
    const k = (t - 0.35) / 0.37;
    const r = Math.round(16 + k * 224);
    const g = Math.round(150 + k * 22);
    const b = Math.round(106 - k * 82);
    return `rgba(${r}, ${g}, ${b}, ${0.70 + k * 0.14})`;
  } else {
    // Amber -> intense coral-rose
    const k = (t - 0.72) / 0.28;
    const r = Math.round(240 + k * 12);
    const g = Math.round(172 - k * 100);
    const b = Math.round(24 + k * 42);
    return `rgba(${r}, ${g}, ${b}, ${0.84 + k * 0.10})`;
  }
}

export const PitchHeatmap: React.FC<PitchHeatmapProps> = ({
  model,
  scoredEvents,
  selectedZone,
  onSelectZone,
  layers,
  actionFilter,
}) => {
  const [hovered, setHovered] = useState<{ col: number; row: number } | null>(null);

  const maxXt = model.highestZone.xt || 0.25;

  const topActions = useMemo(() => {
    return scoredEvents
      .filter((ev) => {
        if (ev.outcome !== 'success' || ev.actionType === 'shot') return false;
        if (actionFilter !== 'all' && ev.actionType !== actionFilter) return false;
        return ev.deltaXt > 0.008;
      })
      .sort((a, b) => b.deltaXt - a.deltaXt)
      .slice(0, 24);
  }, [scoredEvents, actionFilter]);

  const shots = useMemo(() => {
    return scoredEvents.filter((ev) => ev.actionType === 'shot').slice(0, 80);
  }, [scoredEvents]);

  const activeZoneStats = model.zones[selectedZone.row]?.[selectedZone.col];
  const hoveredStats = hovered ? model.zones[hovered.row]?.[hovered.col] : null;

  const cellW = SVG_W / GRID_COLS;
  const cellH = SVG_H / GRID_ROWS;

  return (
    <div className="relative rounded-xl border border-slate-800 bg-slate-900/90 p-3 shadow-xl">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <div className="flex items-center gap-3">
          <span className="font-semibold uppercase tracking-wider text-emerald-400">
            12×8 Expected Threat Grid
          </span>
          <span className="hidden sm:inline text-slate-500">
            Click any zone to inspect Markov probabilities & outgoing transitions
          </span>
        </div>
        <div className="flex items-center gap-2 font-mono text-[11px] text-slate-300">
          <span>ATTACKING DIRECTION</span>
          <span className="text-emerald-400 font-bold">→</span>
        </div>
      </div>

      <div className="relative overflow-hidden rounded-lg border border-emerald-950/80 bg-[#071a15]">
        <svg
          viewBox={`-28 -24 ${SVG_W + 56} ${SVG_H + 56}`}
          className="block w-full h-auto select-none"
          role="img"
          aria-label="Interactive 12 by 8 football pitch Expected Threat heatmap"
        >
          <defs>
            <marker
              id="arrow-pass"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="5.5"
              markerHeight="5.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#34d399" />
            </marker>
            <marker
              id="arrow-carry"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="5.5"
              markerHeight="5.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#fbbf24" />
            </marker>
            <marker
              id="arrow-trans"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#38bdf8" />
            </marker>
            <pattern
              id="trap-hatch"
              width="12"
              height="12"
              patternTransform="rotate(45 0 0)"
              patternUnits="userSpaceOnUse"
            >
              <line x1="0" y1="0" x2="0" y2="12" stroke="rgba(244,63,94,0.45)" strokeWidth="3" />
            </pattern>
          </defs>

          {/* Subtle turf stripes */}
          {Array.from({ length: GRID_COLS }).map((_, c) => (
            <rect
              key={`stripe-${c}`}
              x={c * cellW}
              y={0}
              width={cellW}
              height={SVG_H}
              fill={c % 2 === 0 ? '#09221b' : '#0b2920'}
            />
          ))}

          {/* 12x8 xT Heatmap Cells */}
          {model.zones.map((rowArr, r) =>
            rowArr.map((z, c) => {
              const isSelected = selectedZone.col === c && selectedZone.row === r;
              const isHovered = hovered?.col === c && hovered?.row === r;
              const showTrap = layers.traps && z.pressingTrapIndex >= 22;

              return (
                <g
                  key={z.zoneLabel}
                  className="cursor-pointer"
                  onClick={() => onSelectZone(c, r)}
                  onMouseEnter={() => setHovered({ col: c, row: r })}
                  onMouseLeave={() => setHovered(null)}
                >
                  <rect
                    x={c * cellW + 1}
                    y={r * cellH + 1}
                    width={cellW - 2}
                    height={cellH - 2}
                    rx={3}
                    fill={layers.heatmap ? xtToColor(z.xt, maxXt) : 'rgba(15, 23, 42, 0.15)'}
                    stroke={
                      isSelected
                        ? '#f8fafc'
                        : isHovered
                          ? 'rgba(248, 250, 252, 0.65)'
                          : 'rgba(148, 163, 184, 0.16)'
                    }
                    strokeWidth={isSelected ? 3.5 : isHovered ? 2 : 1}
                  />

                  {/* Pressing-Trap Danger Overlay */}
                  {showTrap && (
                    <>
                      <rect
                        x={c * cellW + 2}
                        y={r * cellH + 2}
                        width={cellW - 4}
                        height={cellH - 4}
                        rx={3}
                        fill="url(#trap-hatch)"
                        stroke="#fb7185"
                        strokeWidth={z.pressingTrapIndex >= 60 ? 3 : 2}
                      />
                      <rect
                        x={c * cellW + 6}
                        y={r * cellH + 6}
                        width={42}
                        height={18}
                        rx={4}
                        fill="rgba(136, 19, 55, 0.9)"
                      />
                      <text
                        x={c * cellW + 27}
                        y={r * cellH + 18.5}
                        textAnchor="middle"
                        fill="#fecdd3"
                        fontSize="11"
                        fontWeight="700"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {Math.round(z.pressingTrapIndex)}
                      </text>
                    </>
                  )}

                  {/* Numeric xT Value */}
                  {layers.heatmap && (
                    <text
                      x={c * cellW + cellW / 2}
                      y={r * cellH + cellH / 2 + 5}
                      textAnchor="middle"
                      fill={z.xt / maxXt > 0.32 ? '#020617' : '#e2e8f0'}
                      fontSize="15"
                      fontWeight={z.xt / maxXt > 0.32 ? '800' : '600'}
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {z.xt.toFixed(3)}
                    </text>
                  )}
                </g>
              );
            })
          )}

          {/* Crisp White Football Pitch Markings */}
          <g
            fill="none"
            stroke="rgba(248, 250, 252, 0.72)"
            strokeWidth="2.4"
            pointerEvents="none"
          >
            {/* Outer boundary */}
            <rect x={0} y={0} width={SVG_W} height={SVG_H} />
            {/* Halfway line & center circle */}
            <line x1={SVG_W / 2} y1={0} x2={SVG_W / 2} y2={SVG_H} />
            <circle cx={SVG_W / 2} cy={SVG_H / 2} r={91.5} />
            <circle cx={SVG_W / 2} cy={SVG_H / 2} r={4} fill="rgba(248,250,252,0.8)" />

            {/* Left Penalty Area & 6-Yard Box */}
            <rect x={0} y={198} width={165} height={404} />
            <rect x={0} y={308} width={55} height={184} />
            <circle cx={110} cy={SVG_H / 2} r={3.5} fill="rgba(248,250,252,0.8)" />
            <path d="M 165 327 A 91.5 91.5 0 0 1 165 473" />
            {/* Left Goal */}
            <rect x={-16} y={363} width={16} height={74} strokeWidth="2.2" />

            {/* Right Penalty Area & 6-Yard Box */}
            <rect x={SVG_W - 165} y={198} width={165} height={404} />
            <rect x={SVG_W - 55} y={308} width={55} height={184} />
            <circle cx={SVG_W - 110} cy={SVG_H / 2} r={3.5} fill="rgba(248,250,252,0.8)" />
            <path d="M 1035 327 A 91.5 91.5 0 0 0 1035 473" />
            {/* Right Goal */}
            <rect x={SVG_W} y={363} width={16} height={74} strokeWidth="2.2" />
          </g>

          {/* Column & Row Coordinate Guides */}
          <g fill="#64748b" fontSize="11" fontFamily="JetBrains Mono, monospace" pointerEvents="none">
            {Array.from({ length: GRID_COLS }).map((_, c) => (
              <text key={`col-${c}`} x={c * cellW + cellW / 2} y={SVG_H + 19} textAnchor="middle">
                C{c + 1}
              </text>
            ))}
            {Array.from({ length: GRID_ROWS }).map((_, r) => (
              <text key={`row-${r}`} x={-15} y={r * cellH + cellH / 2 + 4} textAnchor="middle">
                R{r + 1}
              </text>
            ))}
          </g>

          {/* Top Progressive Passes & Carries Overlay */}
          {layers.actions && (
            <g pointerEvents="none">
              {topActions.map((ev) => {
                const isCarry = ev.actionType === 'carry';
                return (
                  <g key={ev.id} opacity={0.86}>
                    <circle
                      cx={ev.startX * SCALE_X}
                      cy={ev.startY * SCALE_Y}
                      r={4}
                      fill={isCarry ? '#fbbf24' : '#34d399'}
                    />
                    <line
                      x1={ev.startX * SCALE_X}
                      y1={ev.startY * SCALE_Y}
                      x2={ev.endX * SCALE_X}
                      y2={ev.endY * SCALE_Y}
                      stroke={isCarry ? '#fbbf24' : '#34d399'}
                      strokeWidth={Math.min(4, 1.8 + ev.deltaXt * 14)}
                      strokeDasharray={isCarry ? '6 4' : undefined}
                      markerEnd={isCarry ? 'url(#arrow-carry)' : 'url(#arrow-pass)'}
                    />
                  </g>
                );
              })}
            </g>
          )}

          {/* Selected Zone Outgoing Transition Arrows */}
          {activeZoneStats && activeZoneStats.topTransitions.length > 0 && (
            <g pointerEvents="none">
              {activeZoneStats.topTransitions.slice(0, 4).map((tr, idx) => {
                const from = zoneCenter(activeZoneStats.col, activeZoneStats.row);
                const to = zoneCenter(tr.toCol, tr.toRow);
                return (
                  <line
                    key={`tr-${idx}`}
                    x1={from.x * SCALE_X}
                    y1={from.y * SCALE_Y}
                    x2={to.x * SCALE_X}
                    y2={to.y * SCALE_Y}
                    stroke="#38bdf8"
                    strokeWidth={Math.max(2, Math.min(5.5, tr.prob * 26))}
                    strokeOpacity={0.9}
                    markerEnd="url(#arrow-trans)"
                  />
                );
              })}
              <circle
                cx={zoneCenter(activeZoneStats.col, activeZoneStats.row).x * SCALE_X}
                cy={zoneCenter(activeZoneStats.col, activeZoneStats.row).y * SCALE_Y}
                r={7}
                fill="#38bdf8"
                stroke="#020617"
                strokeWidth="2.5"
              />
            </g>
          )}

          {/* Shots Layer */}
          {layers.shots && (
            <g pointerEvents="none">
              {shots.map((s) => {
                const isGoal = s.outcome === 'goal';
                const radius = Math.max(4.5, Math.min(13, 4 + s.xg * 16));
                return (
                  <circle
                    key={s.id}
                    cx={s.startX * SCALE_X}
                    cy={s.startY * SCALE_Y}
                    r={radius}
                    fill={isGoal ? '#10b981' : 'rgba(248, 250, 252, 0.25)'}
                    stroke={isGoal ? '#ffffff' : '#fbbf24'}
                    strokeWidth={isGoal ? 2.2 : 1.6}
                  />
                );
              })}
            </g>
          )}
        </svg>
      </div>

      {/* Bottom Legend & Hover Readout */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-3 text-slate-400">
          <div className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-16 rounded bg-gradient-to-r from-[#0a2326] via-[#10966a] via-60% to-[#fc4842]" />
            <span>Low → High xT</span>
          </div>
          {layers.actions && (
            <>
              <div className="flex items-center gap-1.5">
                <span className="inline-block h-0.5 w-4 bg-emerald-400" />
                <span>Top Passes</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-amber-400" />
                <span>Top Carries</span>
              </div>
            </>
          )}
          <div className="flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 bg-sky-400" />
            <span>Zone Transitions</span>
          </div>
          {layers.traps && (
            <div className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm border border-rose-400 bg-rose-950" />
              <span>Pressing Trap</span>
            </div>
          )}
        </div>

        <div className="font-mono text-[11px] text-slate-300 tabular-nums">
          {hoveredStats ? (
            <span>
              <strong className="text-white">{hoveredStats.zoneLabel}</strong> ·{' '}
              {getZoneTacticalName(hoveredStats.col, hoveredStats.row)} · xT{' '}
              <span className="text-emerald-400 font-semibold">{hoveredStats.xt.toFixed(4)}</span>
            </span>
          ) : (
            <span>
              Selected: <strong className="text-sky-300">{activeZoneStats?.zoneLabel}</strong> ·{' '}
              {activeZoneStats && getZoneTacticalName(activeZoneStats.col, activeZoneStats.row)}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
