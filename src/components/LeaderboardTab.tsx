import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpDown, Award, Layers, TrendingUp } from 'lucide-react';
import { ArchetypeSummary, PlayerStats, TacticalArchetypeId } from '../engine/types';

interface LeaderboardTabProps {
  players: PlayerStats[];
  benchmarks: ArchetypeSummary[];
  activeArchetype: TacticalArchetypeId;
  onSelectArchetype: (id: Exclude<TacticalArchetypeId, 'custom'>) => void;
}

type SortKey =
  | 'totalProgressiveXt'
  | 'passXt'
  | 'carryXt'
  | 'netXt'
  | 'xtPer90'
  | 'passCompletionPct'
  | 'shotXg'
  | 'progressiveActions';

const POS_BADGE: Record<string, string> = {
  GK: 'bg-slate-700/60 text-slate-300 border-slate-600/40',
  CB: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  FB: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  DM: 'bg-teal-500/15 text-teal-300 border-teal-500/30',
  CM: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  AM: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  W: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  ST: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
};

export const LeaderboardTab: React.FC<LeaderboardTabProps> = ({
  players,
  benchmarks,
  activeArchetype,
  onSelectArchetype,
}) => {
  const [sortKey, setSortKey] = useState<SortKey>('totalProgressiveXt');
  const [sortDesc, setSortDesc] = useState(true);

  const sortedPlayers = useMemo(() => {
    return [...players].sort((a, b) => {
      const diff = a[sortKey] - b[sortKey];
      return sortDesc ? -diff : diff;
    });
  }, [players, sortKey, sortDesc]);

  const top10ChartData = useMemo(() => {
    return [...players]
      .sort((a, b) => b.totalProgressiveXt - a.totalProgressiveXt)
      .slice(0, 10)
      .map((p) => ({
        name: p.player,
        passXt: Number(Math.max(0, p.passXt).toFixed(3)),
        carryXt: Number(Math.max(0, p.carryXt).toFixed(3)),
      }));
  }, [players]);

  const benchmarkChartData = useMemo(() => {
    return benchmarks.map((b) => ({
      name: b.shortName,
      'Pass xT': Number(b.totalPassXt.toFixed(2)),
      'Carry xT': Number(b.totalCarryXt.toFixed(2)),
      'Counter-xT Risk': Number(b.totalCounterXtConceded.toFixed(2)),
    }));
  }, [benchmarks]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDesc(!sortDesc);
    } else {
      setSortKey(key);
      setSortDesc(true);
    }
  };

  return (
    <div className="space-y-4">
      {/* 3-Archetype Tactical Comparison Cards */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        {benchmarks.map((b) => {
          const isActive = activeArchetype === b.id;
          return (
            <button
              key={b.id}
              onClick={() => onSelectArchetype(b.id)}
              className={`rounded-xl border p-4 text-left transition ${
                isActive
                  ? 'border-emerald-500/60 bg-emerald-950/25 shadow-lg shadow-emerald-950/40'
                  : 'border-slate-800 bg-slate-900/80 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-mono text-emerald-400">
                    {b.clubName} · {b.formation}
                  </div>
                  <h3 className="text-sm font-bold text-white">{b.name}</h3>
                </div>
                {isActive && (
                  <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 border border-emerald-500/30">
                    ACTIVE
                  </span>
                )}
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2 font-mono tabular-nums">
                <div>
                  <div className="text-[10px] uppercase text-slate-400">Total xT</div>
                  <div className="text-base font-bold text-emerald-400">
                    +{b.totalProgressiveXt.toFixed(2)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-slate-400">Net xT</div>
                  <div className="text-base font-bold text-sky-300">
                    {b.netXt >= 0 ? '+' : ''}
                    {b.netXt.toFixed(2)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-slate-400">Pass %</div>
                  <div className="text-base font-bold text-white">
                    {b.passCompletionPct.toFixed(1)}%
                  </div>
                </div>
              </div>

              {/* Pass vs Carry split bar */}
              <div className="mt-3">
                <div className="mb-1 flex justify-between text-[11px] text-slate-400">
                  <span>Pass xT {b.passSharePct.toFixed(0)}%</span>
                  <span>Carry xT {b.carrySharePct.toFixed(0)}%</span>
                </div>
                <div className="flex h-2 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="bg-emerald-400"
                    style={{ width: `${b.passSharePct}%` }}
                  />
                  <div
                    className="bg-amber-400"
                    style={{ width: `${b.carrySharePct}%` }}
                  />
                </div>
              </div>

              <div className="mt-2.5 flex items-center justify-between border-t border-slate-800/80 pt-2 text-[11px] text-slate-400">
                <span>Top: <strong className="text-slate-200">{b.topPlayerName}</strong></span>
                <span className="font-mono text-emerald-400">+{b.topPlayerXt.toFixed(2)} xT</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Charts Row: Top 10 Players Stacked Bar + Archetype Benchmark Chart */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-emerald-400" />
              <h3 className="text-sm font-semibold text-white">
                Top 10 Ball Progressors — Pass xT vs Carry xT
              </h3>
            </div>
            <span className="text-xs text-slate-400">5-Match Cumulative</span>
          </div>
          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={top10ChartData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 10, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" horizontal={false} />
                <XAxis
                  type="number"
                  stroke="#64748b"
                  fontSize={11}
                  tickFormatter={(v) => Number(v).toFixed(1)}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={110}
                  interval={0}
                  stroke="#cbd5e1"
                  fontSize={11}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="passXt" name="Pass xT" stackId="a" fill="#10b981" radius={[0, 0, 0, 0]} />
                <Bar dataKey="carryXt" name="Carry xT" stackId="a" fill="#f59e0b" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4 lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-sky-400" />
              <h3 className="text-sm font-semibold text-white">
                Tactical Archetype Benchmark
              </h3>
            </div>
            <span className="text-xs text-slate-400">Threat vs Exposure</span>
          </div>
          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={benchmarkChartData}
                margin={{ top: 8, right: 10, left: -12, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="Pass xT" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Carry xT" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Counter-xT Risk" fill="#f43f5e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Sortable Player Leaderboard Table */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-amber-400" />
            <h3 className="text-sm font-semibold text-white">
              Squad Progressive xT Leaderboard
            </h3>
          </div>
          <span className="text-xs text-slate-400">Click column headers to sort</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="py-2 pr-3">#</th>
                <th className="py-2 pr-3">Player</th>
                <th className="py-2 pr-3">Pos</th>
                {(
                  [
                    ['totalProgressiveXt', 'Total xT'],
                    ['passXt', 'Pass xT'],
                    ['carryXt', 'Carry xT'],
                    ['netXt', 'Net xT'],
                    ['xtPer90', 'xT / 90'],
                    ['passCompletionPct', 'Pass %'],
                    ['progressiveActions', 'Prog. Acts'],
                    ['shotXg', 'Shot xG'],
                  ] as [SortKey, string][]
                ).map(([key, label]) => (
                  <th key={key} className="py-2 px-2 text-right">
                    <button
                      onClick={() => handleSort(key)}
                      className={`inline-flex items-center gap-1 hover:text-white ${
                        sortKey === key ? 'text-emerald-400 font-bold' : ''
                      }`}
                    >
                      {label}
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-mono tabular-nums">
              {sortedPlayers.map((p, idx) => (
                <tr key={p.player} className="hover:bg-slate-800/40">
                  <td className="py-2 pr-3 text-slate-500">{idx + 1}</td>
                  <td className="py-2 pr-3 font-sans font-medium text-white">{p.player}</td>
                  <td className="py-2 pr-3">
                    <span
                      className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                        POS_BADGE[p.position] ?? 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {p.position}
                    </span>
                  </td>
                  <td className="py-2 px-2 text-right font-bold text-emerald-400">
                    {p.totalProgressiveXt >= 0 ? '+' : ''}
                    {p.totalProgressiveXt.toFixed(3)}
                  </td>
                  <td className="py-2 px-2 text-right text-slate-200">
                    {p.passXt >= 0 ? '+' : ''}
                    {p.passXt.toFixed(3)}
                  </td>
                  <td className="py-2 px-2 text-right text-amber-300">
                    {p.carryXt >= 0 ? '+' : ''}
                    {p.carryXt.toFixed(3)}
                  </td>
                  <td
                    className={`py-2 px-2 text-right font-semibold ${
                      p.netXt >= 0 ? 'text-sky-300' : 'text-rose-400'
                    }`}
                  >
                    {p.netXt >= 0 ? '+' : ''}
                    {p.netXt.toFixed(3)}
                  </td>
                  <td className="py-2 px-2 text-right text-slate-200">
                    {p.xtPer90.toFixed(3)}
                  </td>
                  <td className="py-2 px-2 text-right text-slate-300">
                    {p.passCompletionPct.toFixed(1)}%
                  </td>
                  <td className="py-2 px-2 text-right text-slate-300">{p.progressiveActions}</td>
                  <td className="py-2 px-2 text-right text-slate-300">{p.shotXg.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
