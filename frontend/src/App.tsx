import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Globe2, TrainTrack, PlugZap } from 'lucide-react';
import type { Twin, Scenario } from './lib/types';
import { TEMPLATE } from './lib/template';
import { buildIndex, loadTwin, saveTwin, downstream } from './lib/twin';
import { resilience } from './lib/resilience';
import { simulate, loadScenarios, saveScenarios, uid } from './lib/sim';
import { PRESETS } from './lib/presets';
import { CHOKEPOINTS } from './lib/geo';
import { loadIndicators, nodeRisk, type Indicators, type RiskParts } from './lib/risk';
import { loadHazards, loadWeather, loadNews, loadFx, exposures as computeExposures, type Hazard, type NodeWx, type News } from './lib/signals';
import { probe } from './lib/api';
import { TopBar, Footer, About, Palette, type Cmd } from './components/Chrome';
import { VIEWS, type View } from './lib/views';
import WorldMap from './components/WorldMap';
import LineDiagram from './components/LineDiagram';
import Departures from './components/Departures';
import { boardRows } from './lib/board';
import Inspector from './components/Inspector';
import StressTest from './components/StressTest';
import Resilience from './components/Resilience';
import Signals, { type Feed, type FeedKey } from './components/Signals';
import Sourcing from './components/Sourcing';
import Ask from './components/Ask';
import TwinEditor from './components/TwinEditor';
import Brief from './components/Brief';
import { Sec } from './components/ui';

const initialView = (): View => {
  const h = location.hash.replace('#', '') as View;
  return VIEWS.some((v) => v.id === h) ? h : 'network';
};

export default function App() {
  const [twin, setTwinRaw] = useState<Twin>(() => loadTwin(TEMPLATE));
  const setTwin = useCallback((t: Twin) => { setTwinRaw(t); saveTwin(t); }, []);
  const [view, setViewRaw] = useState<View>(initialView);
  const setView = useCallback((v: View) => { setViewRaw(v); history.replaceState(null, '', `#${v}`); }, []);
  const [selected, setSelected] = useState<string | null>(null);
  const [closed, setClosed] = useState<string[]>([]);
  const [netMode, setNetMode] = useState<'geo' | 'lines'>('geo');
  const [riskLayer, setRiskLayer] = useState(false);
  const [hazardLayer, setHazardLayer] = useState(true);
  const [modal, setModal] = useState<'palette' | 'about' | 'brief' | null>(null);

  // ---------------------------------------------------------------- live data
  const [ind, setInd] = useState<Indicators | null>(null);
  const [hazards, setHazards] = useState<Hazard[]>([]);
  const [wx, setWx] = useState<NodeWx[]>([]);
  const [news, setNews] = useState<News[]>([]);
  const [fx, setFx] = useState<Record<string, number> | null>(null);
  const [online, setOnline] = useState(false);
  const [feeds, setFeeds] = useState<Record<FeedKey, Feed>>({ hazards: { state: 'idle' }, weather: { state: 'idle' }, news: { state: 'idle' }, fx: { state: 'idle' }, backend: { state: 'idle', note: 'not connected' } });
  const feed = (k: FeedKey, f: Feed) => setFeeds((s) => ({ ...s, [k]: f }));

  const refresh = useCallback(async (k: FeedKey, force = true) => {
    feed(k, { state: 'loading' });
    try {
      if (k === 'hazards') {
        const r = await loadHazards(force);
        setHazards(r.hazards);
        feed(k, { state: r.ok.usgs || r.ok.gdacs ? 'ok' : 'error', at: r.at, note: !r.ok.usgs ? 'USGS offline' : !r.ok.gdacs ? 'GDACS offline' : undefined });
      } else if (k === 'weather') {
        const r = await loadWeather(twin.nodes, force); setWx(r.data); feed(k, { state: 'ok', at: r.at });
      } else if (k === 'news') {
        const r = await loadNews(twin.nodes, force); setNews(r.data); feed(k, { state: 'ok', at: r.at, note: `${r.data.length} headlines` });
      } else if (k === 'fx') {
        const r = await loadFx(force); setFx(r.data.rates); feed(k, { state: 'ok', at: r.at });
      } else {
        const ok = await probe(); setOnline(ok); feed(k, { state: ok ? 'ok' : 'error', at: Date.now(), note: ok ? 'connected' : 'unreachable' });
      }
    } catch (e) { feed(k, { state: 'error', note: (e as Error).message.slice(0, 40) || 'offline' }); }
  }, [twin.nodes]);

  // initial load of the live feeds (fetch-on-mount: the setState calls are the point)
  useEffect(() => {
    loadIndicators().then(setInd).catch(() => setInd(null));
    const t0 = setTimeout(() => { refresh('hazards', false); refresh('weather', false); refresh('fx', false); }, 0);
    const t1 = setTimeout(() => refresh('news', false), 1200); // GDELT dislikes bursts
    return () => { clearTimeout(t0); clearTimeout(t1); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // node set changed (edit / import): refetch the forecast for the new coordinates
  const nodeKey = twin.nodes.map((n) => `${n.id}:${n.lat.toFixed(1)},${n.lon.toFixed(1)}`).join('|');
  const firstKey = useRef(nodeKey);
  useEffect(() => {
    if (nodeKey === firstKey.current) return;
    firstKey.current = nodeKey;
    const t = setTimeout(() => refresh('weather', false), 600); // debounce typing in lat/lon fields
    return () => clearTimeout(t);
  }, [nodeKey, refresh]);

  // ---------------------------------------------------------------- model
  const base = useMemo(() => buildIndex(twin), [twin]);
  const idx = useMemo(() => (closed.length ? buildIndex(twin, closed) : base), [twin, closed, base]);
  const res = useMemo(() => resilience(twin, base), [twin, base]);
  const exposures = useMemo(() => computeExposures(twin.nodes, hazards), [twin.nodes, hazards]);
  const risk = useMemo(() => new Map<string, RiskParts>(twin.nodes.map((n) => [n.id, nodeRisk(n, twin, ind, exposures, wx)])), [twin, ind, exposures, wx]);
  const rows = useMemo(() => boardRows(twin, idx, base, exposures, wx), [twin, idx, base, exposures, wx]);
  const highlight = useMemo(() => (selected ? downstream(twin, selected) : null), [twin, selected]);

  const [scenario, setScenario] = useState<Scenario>(() => structuredClone({ ...PRESETS[0], id: uid() }));
  const result = useMemo(() => simulate(twin, scenario, base), [twin, scenario, base]);
  const [saved, setSavedRaw] = useState<Scenario[]>(loadScenarios);
  const setSaved = (s: Scenario[]) => { setSavedRaw(s); saveScenarios(s); };

  const toggleChoke = (id: string) => setClosed((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  const openScenario = (s: Scenario) => { setScenario(s); setView('stress'); };
  const stressNode = (id: string) => {
    const n = twin.nodes.find((x) => x.id === id); if (!n) return;
    openScenario({ id: uid(), name: `${n.name} outage`, horizon: Math.max(120, Math.ceil(n.ttr * 1.4)), shocks: [{ id: uid(), type: 'node', target: id, start: 0, days: n.ttr, pct: 0 }] });
  };
  const select = (id: string | null) => { setSelected(id); };

  // ---------------------------------------------------------------- keys
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setModal((m) => (m === 'palette' ? null : 'palette')); return; }
      if (e.key === 'Escape') { if (modal) setModal(null); else setSelected(null); return; }
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || modal) return;
      const i = +e.key; if (i >= 1 && i <= VIEWS.length) setView(VIEWS[i - 1].id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modal, setView]);

  const cmds: Cmd[] = useMemo(() => [
    ...VIEWS.map((v, i) => ({ id: `v-${v.id}`, group: 'Go to', label: v.label, hint: String(i + 1), run: () => setView(v.id) })),
    ...PRESETS.map((p) => ({ id: `p-${p.id}`, group: 'Stress test', label: p.name, hint: p.blurb.slice(0, 34), run: () => openScenario(structuredClone({ ...p, id: uid() })) })),
    ...twin.nodes.map((n) => ({ id: `n-${n.id}`, group: 'Node', label: `${n.name} · ${n.city}`, run: () => { setView('network'); setSelected(n.id); } })),
    ...twin.nodes.filter((n) => n.kind !== 'customer' && !n.alternateFor).map((n) => ({ id: `o-${n.id}`, group: 'Outage', label: `${n.name} down ${n.ttr} d`, run: () => stressNode(n.id) })),
    ...CHOKEPOINTS.map((c) => ({ id: `c-${c.id}`, group: 'Chokepoint', label: `${closed.includes(c.id) ? 'Reopen' : 'Close'} ${c.name}`, run: () => { setView('network'); toggleChoke(c.id); } })),
    { id: 'brief', group: 'Export', label: 'Executive brief (print / PDF)', run: () => setModal('brief') },
    { id: 'about', group: 'Help', label: 'About SupplyTwin', run: () => setModal('about') },
    { id: 'refresh', group: 'Signals', label: 'Refresh all live feeds', run: () => { refresh('hazards'); refresh('weather'); refresh('fx'); setTimeout(() => refresh('news'), 1500); } },
    { id: 'backend', group: 'Backend', label: 'Connect to the FastAPI backend', run: () => refresh('backend') },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [twin, closed, refresh, setView]);

  const ctx = useMemo(() => ({ twin, idx: base, res, risk, exposures, wx, news }), [twin, base, res, risk, exposures, wx, news]);

  return (
    <>
      <div className="h-full flex flex-col no-print">
        <TopBar view={view} setView={setView} feeds={feeds} onPalette={() => setModal('palette')} onBrief={() => setModal('brief')} onAbout={() => setModal('about')} />
        <main className="flex-1 min-h-0 overflow-y-auto p-3">
          {view === 'network' && (
            <div className="grid grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_340px] gap-3 lg:h-full min-h-0">
              <div className="flex flex-col gap-3 min-h-0">
                <Sec no="01" title={netMode === 'geo' ? 'Network map' : 'Line diagram'} className="flex-1 min-h-[360px]"
                  right={<>
                    {netMode === 'geo' && <>
                      <button className="chip" data-on={hazardLayer} onClick={() => setHazardLayer(!hazardLayer)}>Hazards</button>
                      <button className="chip" data-on={riskLayer} onClick={() => setRiskLayer(!riskLayer)}>Country risk</button>
                    </>}
                    <div className="seg ml-1">
                      <button data-on={netMode === 'geo'} onClick={() => setNetMode('geo')} className="inline-flex items-center gap-1"><Globe2 size={11} />Geo</button>
                      <button data-on={netMode === 'lines'} onClick={() => setNetMode('lines')} className="inline-flex items-center gap-1"><TrainTrack size={11} />Lines</button>
                    </div>
                  </>}>
                  <div className="flex flex-col h-full">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1.5 border-b border-line text-[10px] num text-chalk-dim shrink-0">
                      {twin.products.map((p) => <span key={p.sku} className="flex items-center gap-1"><span className="w-3 h-1" style={{ background: p.color }} />{p.name}</span>)}
                      {closed.length > 0 && <span className="text-stop font-bold">CLOSED: {closed.map((c) => CHOKEPOINTS.find((x) => x.id === c)?.name).join(', ')}</span>}
                      {highlight && <span className="text-sign">BLAST RADIUS: {highlight.size - 1} downstream of {twin.nodes.find((n) => n.id === selected)?.name}</span>}
                      <span className="ml-auto text-mute hidden sm:inline">{netMode === 'geo' ? '◆ chokepoint: click to close · drag to pan · scroll to zoom' : 'stations by tier · GAP = recovery outlasts stock'}</span>
                    </div>
                    <div className="relative flex-1 min-h-[300px]">
                      {netMode === 'geo'
                        ? <WorldMap twin={twin} idx={idx} baseIdx={base} selected={selected} onSelect={select} closed={closed} onToggleChoke={toggleChoke}
                            hazards={hazards} exposures={exposures} risk={risk} ind={ind} highlight={highlight} riskLayer={riskLayer} hazardLayer={hazardLayer} />
                        : <LineDiagram twin={twin} idx={idx} selected={selected} onSelect={select} risk={risk} res={res} highlight={highlight} />}
                    </div>
                  </div>
                </Sec>
                <Sec no="02" title="Departures" className="lg:h-[250px] shrink-0" right={<span className="label">{rows.filter((r) => r.status !== 'ON TIME').length} of {rows.length} lanes flagged</span>}>
                  <Departures rows={rows} onPick={(id) => { const l = twin.lanes.find((x) => x.id === id); if (l) setSelected(l.from); }} />
                </Sec>
              </div>
              <Sec no="03" title={selected ? 'Inspector' : 'Overview'} className="min-h-0 lg:overflow-y-auto">
                <Inspector twin={twin} idx={idx} base={base} selected={selected} onSelect={select} risk={risk} res={res} exposures={exposures} wx={wx} closed={closed} onToggleChoke={toggleChoke} onStress={stressNode} />
              </Sec>
            </div>
          )}
          {view === 'stress' && <StressTest twin={twin} base={base} scenario={scenario} setScenario={setScenario} result={result} saved={saved} setSaved={setSaved} />}
          {view === 'resilience' && <Resilience twin={twin} setTwin={setTwin} res={res} onStress={stressNode} onSelect={(id) => { setSelected(id); setView('network'); }} />}
          {view === 'signals' && <Signals twin={twin} hazards={hazards} exposures={exposures} wx={wx} news={news} fx={fx} feeds={feeds} refresh={refresh} onScenario={openScenario} onSelect={(id) => { setSelected(id); setView('network'); }} />}
          {view === 'sourcing' && <Sourcing twin={twin} risk={risk} res={res} online={online} />}
          {view === 'ask' && (
            <div className="lg:h-full flex flex-col gap-2">
              {!online && (
                <div className="panel px-3 py-2 text-[12px] text-chalk-dim flex flex-wrap items-center gap-2">
                  Answers come from the in-browser analyst. The original FastAPI multi-agent backend is optional.
                  <button className="btn !py-1 ml-auto" onClick={() => refresh('backend')} disabled={feeds.backend.state === 'loading'}><PlugZap size={12} />{feeds.backend.state === 'loading' ? 'Connecting…' : feeds.backend.state === 'error' ? 'Retry backend' : 'Connect backend'}</button>
                </div>
              )}
              <div className="flex-1 min-h-0"><Ask ctx={ctx} online={online} onScenario={openScenario} /></div>
            </div>
          )}
          {view === 'twin' && <div className="lg:h-full"><TwinEditor twin={twin} setTwin={setTwin} /></div>}
        </main>
        <Footer onAbout={() => setModal('about')} />
      </div>
      {modal === 'palette' && <Palette cmds={cmds} onClose={() => setModal(null)} />}
      {modal === 'about' && <About onClose={() => setModal(null)} />}
      {modal === 'brief' && <Brief twin={twin} idx={base} res={res} risk={risk} scenario={scenario} result={result} exposures={exposures} wx={wx} news={news} onClose={() => setModal(null)} />}
    </>
  );
}
