import React from 'react';
import { AlertTriangle, ArrowUpRight, Crosshair, Target } from 'lucide-react';
import { ZoneStats } from '../engine/types';
import { getZoneLabel, getZoneTacticalName, GRID_COLS, GRID_ROWS } from '../engine/xtSolver';

interface ZoneInspectorProps {
  zone: ZoneStats;
  onSelectZone: (col: number, row: number) => void;
}

export const ZoneInspector: React.FC<ZoneInspectorProps> = ({ zone, onSelectZone }) => {
  const oppLabel = getZoneLabel(GRID_COLS - 1 - zone.col, GRID_ROWS - 1 - zone.row);

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-900/90 p-4 shadow-xl">
      {/* Header */}
      <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded bg-sky-500/15 px-2 py-0.5 font-mono text-xs font-bold text-sky-300 border border-sky-500/30">
              {zone.zoneLabel}
            </span>
            <span className="text-xs font-medium text-slate-400">Zone Inspector</span>
          </div>
          <h3 className="mt-1 text-sm font-semibold text-white">
            {getZoneTacticalName(zone.col, zone.row)}
          </h3>
        </div>
        <div className="text-right">
          <div className="text-[11px] uppercase tracking-wider text-slate-400">Converged xT</div>
          <div className="font-mono text-2xl font-bold text-emerald-400 tabular-nums">
            {zone.xt.toFixed(4)}
          </div>
        </div>
      </div>

      {/* Markov Probabilities */}
      <div>
        <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          <Target className="h-3.5 w-3.5 text-emerald-400" />
          Markov Zone Parameters
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
            <div className="text-[11px] text-slate-400">Shot Prob s(x,y)</div>
            <div className="mt-0.5 font-mono text-sm font-bold text-white tabular-nums">
              {(zone.s * 100).toFixed(1)}%
            </div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
            <div className="text-[11px] text-slate-400">xG/Shot g(x,y)</div>
            <div className="mt-0.5 font-mono text-sm font-bold text-amber-300 tabular-nums">
              {(zone.g * 100).toFixed(1)}%
            </div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
            <div className="text-[11px] text-slate-400">Move Prob m(x,y)</div>
            <div className="mt-0.5 font-mono text-sm font-bold text-sky-300 tabular-nums">
              {(zone.m * 100).toFixed(1)}%
            </div>
          </div>
        </div>

        <div className="mt-2 grid grid-cols-3 gap-2 text-center text-xs">
          <div className="rounded bg-slate-950/50 py-1.5 border border-slate-800/60">
            <span className="text-slate-400">Actions: </span>
            <strong className="font-mono text-slate-200 tabular-nums">{zone.totalActions}</strong>
          </div>
          <div className="rounded bg-slate-950/50 py-1.5 border border-slate-800/60">
            <span className="text-slate-400">Shots: </span>
            <strong className="font-mono text-slate-200 tabular-nums">{zone.shots}</strong>
          </div>
          <div className="rounded bg-slate-950/50 py-1.5 border border-slate-800/60">
            <span className="text-slate-400">Losses: </span>
            <strong className="font-mono text-rose-300 tabular-nums">{zone.turnovers}</strong>
          </div>
        </div>
      </div>

      {/* Pressing-Trap Counter-xT Exposure */}
      <div className="rounded-lg border border-rose-500/20 bg-rose-950/20 p-3">
        <div className="flex items-center justify-between text-xs">
          <span className="flex items-center gap-1.5 font-semibold text-rose-300">
            <AlertTriangle className="h-3.5 w-3.5" />
            Turnover Counter-xT Risk
          </span>
          <span className="font-mono font-bold text-rose-300 tabular-nums">
            {zone.pressingTrapIndex.toFixed(0)}/100
          </span>
        </div>
        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-500 to-rose-500"
            style={{ width: `${Math.min(100, Math.max(2, zone.pressingTrapIndex))}%` }}
          />
        </div>
        <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
          <span>
            Flipped Opp. Zone <strong className="font-mono text-slate-200">{oppLabel}</strong>:{' '}
            <span className="font-mono text-rose-300">{zone.flippedOpponentXt.toFixed(4)} xT</span>
          </span>
          <span className="font-mono text-slate-300 tabular-nums">
            Total: {zone.counterXtRisk.toFixed(3)}
          </span>
        </div>
      </div>

      {/* Top Outgoing Transitions */}
      <div>
        <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          <Crosshair className="h-3.5 w-3.5 text-sky-400" />
          Top Outgoing Transitions T(x,y → z,w)
        </div>
        {zone.topTransitions.length === 0 ? (
          <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-3 text-xs text-slate-500">
            No outgoing completed moves recorded from this zone.
          </div>
        ) : (
          <div className="space-y-1.5">
            {zone.topTransitions.map((tr) => {
              const destLabel = getZoneLabel(tr.toCol, tr.toRow);
              const delta = tr.destXt - zone.xt;
              return (
                <button
                  key={destLabel}
                  onClick={() => onSelectZone(tr.toCol, tr.toRow)}
                  className="flex w-full items-center justify-between rounded-lg border border-slate-800/80 bg-slate-950/60 px-2.5 py-1.5 text-left text-xs transition hover:border-sky-500/40 hover:bg-slate-800/60"
                >
                  <div className="flex items-center gap-2">
                    <ArrowUpRight className="h-3.5 w-3.5 text-sky-400" />
                    <span className="font-mono font-semibold text-white">{destLabel}</span>
                    <span className="text-[11px] text-slate-400">({tr.count}×)</span>
                  </div>
                  <div className="flex items-center gap-3 font-mono tabular-nums">
                    <span className="text-sky-300">{(tr.prob * 100).toFixed(1)}%</span>
                    <span
                      className={
                        delta >= 0 ? 'text-emerald-400 font-semibold' : 'text-slate-400'
                      }
                    >
                      {delta >= 0 ? '+' : ''}
                      {delta.toFixed(3)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
