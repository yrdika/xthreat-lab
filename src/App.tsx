import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Compass,
  Flame,
  ShieldAlert,
  SlidersHorizontal,
  Target,
} from 'lucide-react';
import { FootballEvent, TacticalArchetypeId } from './engine/types';
import { ARCHETYPE_METAS, getArchetypeEvents } from './engine/syntheticMatches';
import { solveXT } from './engine/xtSolver';
import {
  computeArchetypeBenchmarks,
  computePlayerStats,
  getTopPressingTraps,
  scoreEvents,
} from './engine/analytics';
import { PitchHeatmap, PitchLayers } from './components/PitchHeatmap';
import { ZoneInspector } from './components/ZoneInspector';
import { LeaderboardTab } from './components/LeaderboardTab';
import { PressingTrapsTab } from './components/PressingTrapsTab';

type DashboardTab = 'pitch' | 'leaderboard' | 'traps';

export default function App() {
  const [activeTab, setActiveTab] = useState<DashboardTab>('pitch');
  const [archetype, setArchetype] = useState<TacticalArchetypeId>('high-press-433');
  const [customEvents, setCustomEvents] = useState<FootballEvent[] | null>(null);
  const [customName, setCustomName] = useState<string>('');
  const [iterations, setIterations] = useState<number>(8);
  const [selectedZone, setSelectedZone] = useState<{ col: number; row: number }>({
    col: 9,
    row: 3, // Zone 14 (Edge of Box)
  });
  const [actionFilter, setActionFilter] = useState<'all' | 'pass' | 'carry'>('all');
  const [layers, setLayers] = useState<PitchLayers>({
    heatmap: true,
    actions: true,
    traps: false,
    shots: false,
  });

  const activeEvents = useMemo(() => {
    if (archetype === 'custom' && customEvents) return customEvents;
    const id = archetype === 'custom' ? 'high-press-433' : archetype;
    return getArchetypeEvents(id);
  }, [archetype, customEvents]);

  const activeMeta = useMemo(() => {
    if (archetype === 'custom') {
      return {
        name: `Custom CSV (${customName || 'Uploaded'})`,
        clubName: 'Custom Dataset',
        formation: 'Custom',
        tagline: `${activeEvents.length} user-supplied football events`,
      };
    }
    return ARCHETYPE_METAS.find((m) => m.id === archetype)!;
  }, [archetype, customName, activeEvents.length]);

  const model = useMemo(
    () => solveXT(activeEvents, { iterations }),
    [activeEvents, iterations]
  );

  const scoredEvents = useMemo(
    () => scoreEvents(activeEvents, model),
    [activeEvents, model]
  );

  const players = useMemo(() => computePlayerStats(scoredEvents), [scoredEvents]);
  const topTraps = useMemo(() => getTopPressingTraps(model, 10), [model]);
  const benchmarks = useMemo(() => computeArchetypeBenchmarks(iterations), [iterations]);

  const kpis = useMemo(() => {
    let passXt = 0;
    let carryXt = 0;
    let counterXt = 0;
    let passAtt = 0;
    let passComp = 0;
    let shotXg = 0;
    for (const ev of scoredEvents) {
      if (ev.actionType === 'pass') {
        passAtt++;
        if (ev.outcome === 'success') {
          passComp++;
          passXt += ev.deltaXt;
        } else if (ev.outcome === 'turnover') {
          counterXt += ev.counterXtConceded;
        }
      } else if (ev.actionType === 'carry') {
        if (ev.outcome === 'success') carryXt += ev.deltaXt;
        else if (ev.outcome === 'turnover') counterXt += ev.counterXtConceded;
      } else if (ev.actionType === 'shot') {
        shotXg += ev.xg;
      }
    }
    const totalXt = passXt + carryXt;
    const posDenom = Math.max(0, passXt) + Math.max(0, carryXt) || 1;
    return {
      totalXt,
      passXt,
      carryXt,
      passShare: (Math.max(0, passXt) / posDenom) * 100,
      carryShare: (Math.max(0, carryXt) / posDenom) * 100,
      counterXt,
      netXt: totalXt - counterXt,
      passPct: passAtt > 0 ? (passComp / passAtt) * 100 : 0,
      shotXg,
    };
  }, [scoredEvents]);

  const toggleLayer = (key: keyof PitchLayers) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleInspectFromTraps = (col: number, row: number) => {
    setSelectedZone({ col, row });
    setLayers((prev) => ({ ...prev, traps: true }));
    setActiveTab('pitch');
  };

  const handleLoadCustom = (events: FootballEvent[], fileName: string) => {
    setCustomEvents(events);
    setCustomName(fileName);
    setArchetype('custom');
  };

  const selectedZoneStats = model.zones[selectedZone.row][selectedZone.col];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Header */}
      <header className="sticky top-0 z-20 border-b border-slate-800/90 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-500 to-teal-700 shadow-lg shadow-emerald-950/60">
              <Compass className="h-5 w-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-white">xThreatLab</h1>
                <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                  xT 12×8 MARKOV
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Football Expected Threat & Tactical Ball-Progression Explorer
              </p>
            </div>
          </div>

          {/* Dataset Switcher */}
          <div className="flex flex-wrap items-center gap-1.5">
            {ARCHETYPE_METAS.map((m) => {
              const active = archetype === m.id;
              return (
                <button
                  key={m.id}
                  onClick={() => setArchetype(m.id)}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                    active
                      ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200'
                      : 'border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  {m.shortName}
                </button>
              );
            })}
            {customEvents && (
              <button
                onClick={() => setArchetype('custom')}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                  archetype === 'custom'
                    ? 'border-sky-500/60 bg-sky-500/15 text-sky-200'
                    : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
                }`}
              >
                Custom CSV
              </button>
            )}
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mx-auto flex max-w-[1360px] items-center justify-between gap-2 px-4 pb-2">
          <nav className="flex items-center gap-1">
            {(
              [
                ['pitch', 'Pitch & xT Explorer', Target],
                ['leaderboard', 'Player Leaderboard & Tactics', BarChart3],
                ['traps', 'Pressing Traps & Convergence', ShieldAlert],
              ] as const
            ).map(([id, label, Icon]) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  onClick={() => setActiveTab(id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-slate-800 text-white shadow-inner'
                      : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 ${active ? 'text-emerald-400' : ''}`} />
                  {label}
                </button>
              );
            })}
          </nav>

          <div className="hidden md:flex items-center gap-2 text-xs text-slate-400">
            <span className="font-semibold text-slate-200">{activeMeta.clubName}</span>
            <span>·</span>
            <span>{activeEvents.length.toLocaleString()} events</span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-[1360px] px-4 py-4">
        {activeTab === 'pitch' && (
          <div className="space-y-4">
            {/* KPI Summary Cards */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
                <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-slate-400">
                  <span>Total Progressive xT</span>
                  <Flame className="h-3.5 w-3.5 text-emerald-400" />
                </div>
                <div className="mt-1 font-mono text-2xl font-bold text-emerald-400 tabular-nums">
                  +{kpis.totalXt.toFixed(2)}
                </div>
                <div className="mt-1 text-[11px] text-slate-400">
                  Pass {kpis.passShare.toFixed(0)}% · Carry {kpis.carryShare.toFixed(0)}%
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
                <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-slate-400">
                  <span>Net xT (After Risk)</span>
                  <Activity className="h-3.5 w-3.5 text-sky-400" />
                </div>
                <div className="mt-1 font-mono text-2xl font-bold text-sky-300 tabular-nums">
                  {kpis.netXt >= 0 ? '+' : ''}
                  {kpis.netXt.toFixed(2)}
                </div>
                <div className="mt-1 text-[11px] text-rose-300/90 font-mono">
                  −{kpis.counterXt.toFixed(2)} Counter-xT Risk
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
                <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-slate-400">
                  <span>Peak Threat Zone</span>
                  <Target className="h-3.5 w-3.5 text-amber-400" />
                </div>
                <div className="mt-1 font-mono text-2xl font-bold text-amber-300 tabular-nums">
                  {model.highestZone.xt.toFixed(3)}
                </div>
                <div className="mt-1 text-[11px] text-slate-400">
                  Zone <strong className="font-mono text-slate-200">{model.highestZone.label}</strong>
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
                <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-slate-400">
                  <span>Pass % & Shot xG</span>
                  <BarChart3 className="h-3.5 w-3.5 text-emerald-400" />
                </div>
                <div className="mt-1 font-mono text-2xl font-bold text-white tabular-nums">
                  {kpis.passPct.toFixed(1)}%
                </div>
                <div className="mt-1 text-[11px] text-slate-400">
                  Total Shot xG: <strong className="font-mono text-slate-200">{kpis.shotXg.toFixed(2)}</strong>
                </div>
              </div>

              <div className="col-span-2 rounded-xl border border-slate-800 bg-slate-900/90 p-3.5 lg:col-span-1">
                <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-slate-400">
                  <span>Bellman Residual</span>
                  {model.finalResidual < 1e-4 ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                  )}
                </div>
                <div className="mt-1 font-mono text-xl font-bold text-white tabular-nums">
                  {model.finalResidual.toExponential(2)}
                </div>
                <div className="mt-1 text-[11px] text-emerald-400">
                  {model.finalResidual < 1e-4 ? 'Converged (<1e-4)' : `Iteration k=${iterations}`}
                </div>
              </div>
            </div>

            {/* Pitch Controls Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/80 px-3.5 py-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 flex items-center gap-1 text-xs font-semibold text-slate-400">
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Layers:
                </span>
                {(
                  [
                    ['heatmap', 'xT Heatmap'],
                    ['actions', 'Top Actions'],
                    ['traps', 'Pressing Traps'],
                    ['shots', 'Shots'],
                  ] as [keyof PitchLayers, string][]
                ).map(([key, label]) => (
                  <button
                    key={key}
                    onClick={() => toggleLayer(key)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                      layers[key]
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                        : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 p-0.5 text-xs">
                  {(['all', 'pass', 'carry'] as const).map((f) => (
                    <button
                      key={f}
                      onClick={() => setActionFilter(f)}
                      className={`rounded-md px-2.5 py-1 font-medium capitalize transition ${
                        actionFilter === f
                          ? 'bg-slate-800 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {f === 'all' ? 'All Moves' : f === 'pass' ? 'Passes' : 'Carries'}
                    </button>
                  ))}
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-300">
                  <span className="text-slate-400">Markov k:</span>
                  <input
                    type="range"
                    min={1}
                    max={10}
                    value={iterations}
                    onChange={(e) => setIterations(Number(e.target.value))}
                    className="w-24 accent-emerald-500"
                  />
                  <span className="w-5 font-mono font-bold text-emerald-400 tabular-nums">
                    {iterations}
                  </span>
                </label>
              </div>
            </div>

            {/* Pitch + Zone Inspector Grid */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="lg:col-span-8">
                <PitchHeatmap
                  model={model}
                  scoredEvents={scoredEvents}
                  selectedZone={selectedZone}
                  onSelectZone={(col, row) => setSelectedZone({ col, row })}
                  layers={layers}
                  actionFilter={actionFilter}
                />
              </div>
              <div className="lg:col-span-4">
                <ZoneInspector
                  zone={selectedZoneStats}
                  onSelectZone={(col, row) => setSelectedZone({ col, row })}
                />
              </div>
            </div>
          </div>
        )}

        {activeTab === 'leaderboard' && (
          <LeaderboardTab
            players={players}
            benchmarks={benchmarks}
            activeArchetype={archetype}
            onSelectArchetype={(id) => setArchetype(id)}
          />
        )}

        {activeTab === 'traps' && (
          <PressingTrapsTab
            model={model}
            topTraps={topTraps}
            onInspectZoneOnPitch={handleInspectFromTraps}
            onLoadCustomEvents={handleLoadCustom}
          />
        )}
      </main>
    </div>
  );
}
