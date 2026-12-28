import React, { useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertOctagon,
  BookOpen,
  CheckCircle2,
  Download,
  MapPin,
  Upload,
} from 'lucide-react';
import { FootballEvent, XTModelResult, ZoneStats } from '../engine/types';
import { getZoneLabel, getZoneTacticalName, GRID_COLS, GRID_ROWS } from '../engine/xtSolver';
import { generateSampleCsv, parseEventCsv } from '../engine/csvParser';

interface PressingTrapsTabProps {
  model: XTModelResult;
  topTraps: ZoneStats[];
  onInspectZoneOnPitch: (col: number, row: number) => void;
  onLoadCustomEvents: (events: FootballEvent[], fileName: string) => void;
}

export const PressingTrapsTab: React.FC<PressingTrapsTabProps> = ({
  model,
  topTraps,
  onInspectZoneOnPitch,
  onLoadCustomEvents,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadStatus, setUploadStatus] = useState<{
    type: 'success' | 'error';
    message: string;
    details?: string[];
  } | null>(null);

  const convergenceData = model.history.map((h) => ({
    iter: `k=${h.iteration}`,
    maxResidual: Number(h.maxResidual.toFixed(6)),
    totalGridXt: Number(h.totalGridXt.toFixed(3)),
  }));

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '');
      const parsed = parseEventCsv(text);
      if (parsed.events.length === 0) {
        setUploadStatus({
          type: 'error',
          message: 'No valid events could be parsed from this CSV.',
          details: parsed.errors.slice(0, 5),
        });
        return;
      }
      onLoadCustomEvents(parsed.events, file.name);
      setUploadStatus({
        type: 'success',
        message: `Loaded ${parsed.events.length} events from "${file.name}".`,
        details: parsed.errors.length > 0 ? parsed.errors.slice(0, 4) : undefined,
      });
    };
    reader.readAsText(file);
  };

  const handleDownloadSample = () => {
    const csv = generateSampleCsv();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'xthreatlab-sample-events.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleLoadSampleDemo = () => {
    const parsed = parseEventCsv(generateSampleCsv());
    onLoadCustomEvents(parsed.events, 'xthreatlab-sample-events.csv');
    setUploadStatus({
      type: 'success',
      message: `Loaded built-in sample CSV (${parsed.events.length} events) into the Markov solver.`,
    });
  };

  return (
    <div className="space-y-4">
      {/* Top Row: Pressing Traps + Bellman Convergence */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Pressing-Trap Danger Zones */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertOctagon className="h-4 w-4 text-rose-400" />
              <h3 className="text-sm font-semibold text-white">
                Pressing-Trap Vulnerability Zones
              </h3>
            </div>
            <span className="text-xs text-slate-400">Turnovers × Flipped Opponent xT</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="py-2 pr-2">Zone</th>
                  <th className="py-2 pr-2">Tactical Area</th>
                  <th className="py-2 px-2 text-right">Losses</th>
                  <th className="py-2 px-2 text-right">Opp. xT</th>
                  <th className="py-2 px-2 text-right">Risk xT</th>
                  <th className="py-2 px-2 text-right">Danger</th>
                  <th className="py-2 pl-2 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-mono tabular-nums">
                {topTraps.slice(0, 8).map((z) => {
                  const oppLabel = getZoneLabel(GRID_COLS - 1 - z.col, GRID_ROWS - 1 - z.row);
                  return (
                    <tr key={z.zoneLabel} className="hover:bg-slate-800/40">
                      <td className="py-2 pr-2 font-bold text-rose-300">{z.zoneLabel}</td>
                      <td className="py-2 pr-2 font-sans text-slate-200">
                        {getZoneTacticalName(z.col, z.row)}
                        <span className="ml-1.5 font-mono text-[10px] text-slate-500">
                          (→ {oppLabel})
                        </span>
                      </td>
                      <td className="py-2 px-2 text-right text-slate-200">{z.turnovers}</td>
                      <td className="py-2 px-2 text-right text-amber-300">
                        {z.flippedOpponentXt.toFixed(3)}
                      </td>
                      <td className="py-2 px-2 text-right font-semibold text-rose-400">
                        {z.counterXtRisk.toFixed(3)}
                      </td>
                      <td className="py-2 px-2 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <div className="h-1.5 w-12 overflow-hidden rounded-full bg-slate-800">
                            <div
                              className="h-full bg-gradient-to-r from-amber-400 to-rose-500"
                              style={{ width: `${Math.min(100, z.pressingTrapIndex)}%` }}
                            />
                          </div>
                          <span className="w-7 text-right text-[11px] text-slate-300">
                            {Math.round(z.pressingTrapIndex)}
                          </span>
                        </div>
                      </td>
                      <td className="py-2 pl-2 text-right">
                        <button
                          onClick={() => onInspectZoneOnPitch(z.col, z.row)}
                          className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-1 font-sans text-[11px] text-sky-300 hover:bg-slate-700"
                        >
                          <MapPin className="h-3 w-3" />
                          Pitch
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Bellman Convergence Curve */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4 lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-emerald-400" />
              <h3 className="text-sm font-semibold text-white">
                Bellman Fixed-Point Convergence
              </h3>
            </div>
            <span
              className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                model.finalResidual < 1e-4
                  ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                  : 'border-amber-500/30 bg-amber-500/15 text-amber-300'
              }`}
            >
              res: {model.finalResidual.toExponential(2)}
            </span>
          </div>

          <div className="h-[225px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={convergenceData}
                margin={{ top: 8, right: 12, left: -6, bottom: 4 }}
              >
                <defs>
                  <linearGradient id="resGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="iter" stroke="#94a3b8" fontSize={11} />
                <YAxis
                  stroke="#64748b"
                  fontSize={11}
                  tickFormatter={(v) => Number(v).toFixed(3)}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                  formatter={(value: number) => [value.toExponential(3), 'Max |ΔxT|']}
                />
                <Area
                  type="monotone"
                  dataKey="maxResidual"
                  name="Max |ΔxT|"
                  stroke="#10b981"
                  strokeWidth={2.2}
                  fill="url(#resGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-2 grid grid-cols-3 gap-2 text-center font-mono text-xs tabular-nums">
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2">
              <div className="text-[10px] text-slate-400">Iterations</div>
              <div className="font-bold text-white">{model.iterations}</div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2">
              <div className="text-[10px] text-slate-400">Grid Sum xT</div>
              <div className="font-bold text-emerald-400">
                {model.history[model.history.length - 1]?.totalGridXt.toFixed(2)}
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2">
              <div className="text-[10px] text-slate-400">Peak Zone</div>
              <div className="font-bold text-amber-300">{model.highestZone.xt.toFixed(3)}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Row: Custom CSV Upload + Methodology */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4 lg:col-span-6">
          <div className="mb-2 flex items-center gap-2">
            <Upload className="h-4 w-4 text-sky-400" />
            <h3 className="text-sm font-semibold text-white">
              Custom Match Event-Log CSV Upload
            </h3>
          </div>
          <p className="text-xs text-slate-400">
            Run the 12×8 Markov solver client-side on your own StatsBomb/Opta-style event logs
            (standard 120×80 pitch coordinates, zero data leaves your browser).
          </p>

          <div className="mt-3 rounded-lg border border-slate-800 bg-slate-950/70 p-2.5 font-mono text-[11px] text-slate-300">
            player,position,action_type,start_x,start_y,end_x,end_y,outcome,xg
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500"
            >
              <Upload className="h-3.5 w-3.5" />
              Upload CSV File
            </button>
            <button
              onClick={handleDownloadSample}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5" />
              Download Sample CSV
            </button>
            <button
              onClick={handleLoadSampleDemo}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs font-medium text-sky-300 transition hover:bg-sky-500/20"
            >
              Try Sample CSV
            </button>
          </div>

          {uploadStatus && (
            <div
              className={`mt-3 rounded-lg border p-2.5 text-xs ${
                uploadStatus.type === 'success'
                  ? 'border-emerald-500/30 bg-emerald-950/30 text-emerald-200'
                  : 'border-rose-500/30 bg-rose-950/30 text-rose-200'
              }`}
            >
              <div className="flex items-center gap-1.5 font-semibold">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {uploadStatus.message}
              </div>
              {uploadStatus.details && (
                <ul className="mt-1 list-disc pl-5 text-[11px] opacity-85">
                  {uploadStatus.details.map((d, i) => (
                    <li key={i}>{d}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4 lg:col-span-6">
          <div className="mb-2 flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-emerald-400" />
            <h3 className="text-sm font-semibold text-white">
              Mathematical Formulation & Methodology
            </h3>
          </div>
          <div className="space-y-2 text-xs text-slate-300 leading-relaxed">
            <p>
              The pitch (120×80) is discretized into <strong className="text-white">96 zones</strong>{' '}
              (12×8). Each zone estimates empirical shot probability <span className="font-mono text-emerald-300">s(x,y)</span>,
              xG-per-shot <span className="font-mono text-amber-300">g(x,y)</span>, move probability{' '}
              <span className="font-mono text-sky-300">m(x,y) = 1 − s(x,y)</span>, and transition matrix{' '}
              <span className="font-mono text-sky-300">T((x,y)→(z,w))</span> with Dirichlet/Laplace smoothing.
            </p>
            <div className="rounded-lg border border-slate-800 bg-slate-950/80 px-3 py-2 font-mono text-[11px] text-emerald-300">
              xT^(k+1)(x,y) = s(x,y)·g(x,y) + m(x,y)·γ · Σ T((x,y)→(z,w)) · xT^(k)(z,w)
            </div>
            <p>
              Every completed pass or carry receives <span className="font-mono text-white">ΔxT = xT(end) − xT(start)</span>.
              When a turnover occurs at <span className="font-mono text-white">(c, r)</span>,{' '}
              <strong className="text-rose-300">Counter-xT Conceded</strong> evaluates the opponent's immediate
              threat on the flipped pitch <span className="font-mono text-rose-300">xT(11−c, 7−r)</span>,
              exposing high-risk pressing traps in build-up zones.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
