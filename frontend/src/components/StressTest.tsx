import { useMemo, useState } from 'react';
import { Plus, Trash2, Save, Plane, Boxes, Shuffle, Factory, TrendingUp, ShieldCheck, CircleCheck, Anchor, Waypoints } from 'lucide-react';
import type { Twin, Scenario, Shock, ShockType } from '../lib/types';
import type { Index } from '../lib/twin';
import { simulate, shockLabel, uid, type SimResult, type FlowSim, type Rec } from '../lib/sim';
import { PRESETS } from '../lib/presets';
import { CHOKEPOINTS } from '../lib/geo';
import { Sec, Stat } from './ui';
import { money, int } from '../lib/format';

interface Props {
  twin: Twin; base: Index; scenario: Scenario; setScenario: (s: Scenario) => void; result: SimResult;
  saved: Scenario[]; setSaved: (s: Scenario[]) => void;
}

const TYPES: { t: ShockType; label: string }[] = [
  { t: 'chokepoint', label: 'Chokepoint' }, { t: 'node', label: 'Node outage' }, { t: 'demand', label: 'Demand' }, { t: 'commodity', label: 'Commodity' }, { t: 'fx', label: 'FX' },
];

function targetsFor(t: ShockType, twin: Twin): { v: string; l: string }[] {
  switch (t) {
    case 'chokepoint': return CHOKEPOINTS.map((c) => ({ v: c.id, l: c.name }));
    case 'node': return twin.nodes.filter((n) => n.kind !== 'customer' && !n.alternateFor).map((n) => ({ v: n.id, l: n.name }));
    case 'demand': return [{ v: '*', l: 'All SKUs' }, ...twin.products.map((p) => ({ v: p.sku, l: p.name }))];
    case 'commodity': return [...new Set(twin.products.flatMap((p) => p.materials.map((m) => m.name)))].map((m) => ({ v: m, l: m }));
    case 'fx': return [...new Set(twin.nodes.map((n) => n.currency).filter(Boolean) as string[])].map((c) => ({ v: c, l: c }));
  }
}
const defaultShock = (t: ShockType, twin: Twin): Shock => {
  const target = targetsFor(t, twin)[0]?.v ?? '';
  const node = twin.nodes.find((n) => n.id === target);
  return { id: uid(), type: t, target, start: 0, days: t === 'node' ? node?.ttr ?? 30 : t === 'chokepoint' ? 60 : t === 'demand' ? 30 : 120, pct: t === 'demand' ? 30 : t === 'commodity' ? 40 : t === 'fx' ? 8 : 0 };
};

export default function StressTest({ twin, base, scenario, setScenario, result, saved, setSaved }: Props) {
  const [adding, setAdding] = useState(false);
  const upd = (id: string, patch: Partial<Shock>) => setScenario({ ...scenario, shocks: scenario.shocks.map((s) => (s.id === id ? { ...s, ...patch } : s)) });
  const r = result;
  const hit = r.flows.filter((f) => f.hit);
  const compare = useMemo(() => saved.map((s) => ({ s, r: simulate(twin, s, base) })), [saved, twin, base]);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] lg:grid-cols-[360px_minmax(0,1fr)] gap-3 lg:h-full min-h-0">
      {/* builder */}
      <div className="flex flex-col gap-3 min-h-0 lg:overflow-y-auto">
        <Sec no="A" title="Presets">
          <div className="grid grid-cols-2 gap-1.5 p-2.5">
            {PRESETS.map((p) => (
              <button key={p.id} title={p.blurb} onClick={() => setScenario(structuredClone({ ...p, id: uid() }))}
                className={`text-left px-2 py-1.5 border text-[12px] font-bold uppercase tracking-wide leading-tight hover:border-sign ${scenario.name === p.name ? 'border-sign text-sign' : 'border-line-2'}`}>
                {p.name}<div className="font-normal normal-case tracking-normal text-[10px] text-mute mt-0.5 line-clamp-2">{p.blurb}</div>
              </button>
            ))}
          </div>
        </Sec>
        <Sec no="B" title="Scenario" right={<button className="btn !py-1" onClick={() => {
          const name = scenario.name || 'Untitled';
          setSaved([...saved.filter((s) => s.name !== name), { ...structuredClone(scenario), id: uid(), name }]);
        }}><Save size={12} /> Save</button>}>
          <div className="p-2.5 space-y-2.5">
            <div className="grid grid-cols-[1fr_92px] gap-2">
              <label><div className="label mb-1">Name</div><input className="field" value={scenario.name} onChange={(e) => setScenario({ ...scenario, name: e.target.value })} /></label>
              <label><div className="label mb-1">Horizon d</div><input type="number" min={14} max={365} className="field num" value={scenario.horizon} onChange={(e) => setScenario({ ...scenario, horizon: Math.max(14, Math.min(365, +e.target.value || 120)) })} /></label>
            </div>
            {scenario.shocks.length === 0 && <div className="text-[12px] text-mute border border-dashed border-line-2 p-3 text-center">No shocks yet. Pick a preset or add one.</div>}
            {scenario.shocks.map((s) => (
              <div key={s.id} className="border border-line-2 bg-ink p-2 space-y-1.5 animate-rise">
                <div className="flex gap-1.5">
                  <select className="field !py-1 !text-[12px] !w-[118px]" value={s.type} onChange={(e) => { const d = defaultShock(e.target.value as ShockType, twin); upd(s.id, { ...d, id: s.id }); }}>
                    {TYPES.map((t) => <option key={t.t} value={t.t}>{t.label}</option>)}
                  </select>
                  <select className="field !py-1 !text-[12px] flex-1 min-w-0" value={s.target} onChange={(e) => {
                    const n = twin.nodes.find((x) => x.id === e.target.value);
                    upd(s.id, { target: e.target.value, ...(s.type === 'node' && n ? { days: n.ttr } : {}) });
                  }}>
                    {targetsFor(s.type, twin).map((t) => <option key={t.v} value={t.v}>{t.l}</option>)}
                  </select>
                  <button className="btn btn-ghost !p-1" onClick={() => setScenario({ ...scenario, shocks: scenario.shocks.filter((x) => x.id !== s.id) })} aria-label="Remove shock"><Trash2 size={13} /></button>
                </div>
                <div className="flex gap-3 items-center text-[11px] text-chalk-dim">
                  <label className="flex items-center gap-1">day <input type="number" className="field-num !w-14" value={s.start} min={0} onChange={(e) => upd(s.id, { start: Math.max(0, +e.target.value || 0) })} /></label>
                  <label className="flex items-center gap-1">for <input type="number" className="field-num !w-14" value={s.days} min={1} onChange={(e) => upd(s.id, { days: Math.max(1, +e.target.value || 1) })} /> d</label>
                  {(s.type === 'demand' || s.type === 'commodity' || s.type === 'fx') && (
                    <label className="flex items-center gap-1">Δ <input type="number" className="field-num !w-14" value={s.pct} onChange={(e) => upd(s.id, { pct: +e.target.value || 0 })} /> %</label>
                  )}
                </div>
              </div>
            ))}
            {adding ? (
              <div className="flex flex-wrap gap-1.5">
                {TYPES.map((t) => <button key={t.t} className="chip" onClick={() => { setScenario({ ...scenario, shocks: [...scenario.shocks, defaultShock(t.t, twin)] }); setAdding(false); }}>+ {t.label}</button>)}
              </div>
            ) : <button className="btn w-full justify-center" onClick={() => setAdding(true)}><Plus size={13} /> Add shock</button>}
            <div className="text-[10px] text-mute leading-relaxed">
              Shocks start on a day and last a number of days. Ocean lanes re-route over the sea-lane graph; buffers, diversion
              ({Math.round(twin.params.divertShare * 100)}%), backorders ({Math.round(twin.params.backorder * 100)}%) and recovery surge (+{Math.round(twin.params.recoverySurge * 100)}%) come from Twin settings.
            </div>
          </div>
        </Sec>
        {compare.length > 0 && (
          <Sec no="C" title="Saved scenarios">
            <table className="tbl">
              <thead><tr><th>Name</th><th className="text-right">Impact</th><th className="text-right">Stockouts</th><th /></tr></thead>
              <tbody>
                {[...compare].sort((a, b) => b.r.totals.total - a.r.totals.total).map(({ s, r: x }) => (
                  <tr key={s.id} className="cursor-pointer" onClick={() => setScenario(structuredClone(s))}>
                    <td className="truncate max-w-[130px]">{s.name}</td>
                    <td className="text-right num">{money(x.totals.total)}</td>
                    <td className="text-right num">{x.flows.filter((f) => f.stockoutDays > 0).length}/{x.flows.length}</td>
                    <td className="text-right"><button className="btn btn-ghost !p-1" onClick={(e) => { e.stopPropagation(); setSaved(saved.filter((y) => y.id !== s.id)); }} aria-label="Delete"><Trash2 size={12} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Sec>
        )}
      </div>

      {/* results */}
      <div className="flex flex-col gap-3 min-h-0 lg:overflow-y-auto pr-0.5">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
          <Stat label="Total impact" value={money(r.totals.total)} tone={r.totals.total > 1e6 ? 'stop' : r.totals.total > 0 ? 'sign' : 'go'} sub={`${r.horizon}-day horizon`} />
          <Stat label="Revenue lost" value={money(r.totals.lostRevenue)} sub={`${int(r.totals.lostUnits)} units`} />
          <Stat label="Margin lost" value={money(r.totals.lostMargin)} sub={`${int(r.totals.delayedUnits)} units backordered`} />
          <Stat label="Extra freight" value={money(r.totals.freightExtra)} sub="reroutes & diversion" />
          <Stat label="Cost shock" value={money(r.totals.costImpact)} sub={`after ${Math.round(twin.params.passThrough * 100)}% pass-through`} />
        </div>

        <Sec no="D" title="Fill rate by day" right={<span className="label">{scenario.shocks.map((s) => shockLabel(s, twin.nodes)).join(' · ') || 'baseline'}</span>}>
          <FillStrip r={r} scenario={scenario} />
        </Sec>

        <Sec no="E" title="DC stock, units" right={<span className="label hidden sm:inline">line = stock · dashed = safety · red = stockout · yellow band = shock</span>}>
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-px bg-line">
            {(hit.length ? hit : r.flows).map((f) => <StockChart key={f.id} f={f} sc={scenario} safety={twin.flows.find((x) => x.id === f.id)?.safety ?? 0} onHand={twin.flows.find((x) => x.id === f.id)?.onHand ?? 0} />)}
          </div>
          {!hit.length && <div className="text-[11px] text-mute px-3 py-2">No flow is touched by this scenario.</div>}
        </Sec>

        <div className="grid xl:grid-cols-2 gap-3">
          <Sec no="F" title="What happens">
            <div className="p-3 space-y-2 text-[12px]">
              {r.lanes.map((l) => (
                <div key={l.lane} className="flex items-center gap-2"><Waypoints size={13} className="text-sign shrink-0" />
                  <span>{base.node.get(l.from)?.city} → {base.node.get(l.to)?.city}</span>
                  <span className="ml-auto num whitespace-nowrap">{l.blocked ? <span className="text-stop">no route</span> : <>{l.base.toFixed(1)} → <b className="text-sign">{l.worst.toFixed(1)} d</b></>}{l.via.includes('cape') && <span className="text-mute"> · Cape</span>}</span>
                </div>
              ))}
              {hit.map((f) => (
                <div key={f.id} className="border-t border-line pt-2">
                  <div className="flex items-center gap-2"><span className="w-2 h-2" style={{ background: f.color }} /><b>{f.product}</b><span className="text-mute">→ {f.dc}</span>
                    <span className={`ml-auto num ${f.firstStockout === null ? 'text-go' : 'text-stop'}`}>{f.firstStockout === null ? `min ${f.minCover.toFixed(0)} d cover` : `out day ${f.firstStockout}, ${f.stockoutDays} d`}</span></div>
                  <ul className="text-[11px] text-chalk-dim mt-1 space-y-0.5">{f.causes.map((c) => <li key={c}>· {c}</li>)}</ul>
                </div>
              ))}
              {r.notes.map((n) => <div key={n} className="text-[11px] text-mute">Note: {n}</div>)}
              {!hit.length && !r.lanes.length && !r.notes.length && <div className="text-mute">Baseline: nothing disrupted.</div>}
            </div>
          </Sec>
          <Sec no="G" title="Recommended moves">
            <div className="p-3 space-y-2.5">{r.recs.map((x, i) => <RecCard key={i} r={x} />)}</div>
          </Sec>
        </div>
      </div>
    </div>
  );
}

const REC_ICON: Record<Rec['kind'], typeof Plane> = { air: Plane, stock: Boxes, alt: Factory, divert: Anchor, hedge: ShieldCheck, expedite: TrendingUp, ok: CircleCheck };
function RecCard({ r }: { r: Rec }) {
  const I = REC_ICON[r.kind] ?? Shuffle;
  const max = Math.max(r.cost ?? 0, r.saves ?? 0, 1);
  return (
    <div className="border border-line-2 p-2.5 bg-ink">
      <div className="flex items-start gap-2">
        <I size={15} className={r.kind === 'ok' ? 'text-go mt-0.5' : 'text-sign mt-0.5'} />
        <div className="min-w-0 flex-1">
          <div className="font-extrabold text-[12.5px] uppercase tracking-wide">{r.title}{r.later && <span className="chip !cursor-default ml-2 align-middle">next time</span>}</div>
          <div className="text-[11.5px] text-chalk-dim mt-0.5 leading-relaxed">{r.detail}</div>
        </div>
      </div>
      {(r.cost !== undefined || r.saves !== undefined) && (
        <div className="mt-2 space-y-1 text-[10px] num">
          {r.saves !== undefined && <div className="grid grid-cols-[44px_1fr_56px] items-center gap-2"><span className="text-mute">SAVES</span><div className="h-1.5 bg-ink-3"><div className="h-full bg-go" style={{ width: `${(r.saves / max) * 100}%` }} /></div><span className="text-right">{money(r.saves)}</span></div>}
          {r.cost !== undefined && <div className="grid grid-cols-[44px_1fr_56px] items-center gap-2"><span className="text-mute">COSTS</span><div className="h-1.5 bg-ink-3"><div className="h-full bg-stop" style={{ width: `${(r.cost / max) * 100}%` }} /></div><span className="text-right">{money(r.cost)}</span></div>}
        </div>
      )}
    </div>
  );
}

function FillStrip({ r, scenario }: { r: SimResult; scenario: Scenario }) {
  const H = r.horizon;
  return (
    <div className="px-3 py-2.5">
      <svg viewBox={`0 0 ${H} 30`} preserveAspectRatio="none" className="w-full h-10 block">
        {scenario.shocks.map((s) => <rect key={s.id} x={s.start} y={0} width={Math.min(s.days, H - s.start)} height={4} fill="var(--color-sign)" opacity={0.8} />)}
        {r.daily.map((d, i) => <rect key={i} x={i + 0.06} y={6} width={0.88} height={24} fill={d.fill > 0.999 ? '#2a5a3c' : d.fill > 0.9 ? 'var(--color-sign)' : 'var(--color-stop)'} opacity={d.fill > 0.999 ? 0.9 : 0.35 + (1 - d.fill) * 0.65} />)}
      </svg>
      <div className="flex justify-between num text-[10px] text-mute mt-1"><span>day 0</span><span>min fill {(Math.min(...r.daily.map((d) => d.fill)) * 100).toFixed(0)}%</span><span>day {H}</span></div>
    </div>
  );
}

function StockChart({ f, sc, safety, onHand }: { f: FlowSim; sc: Scenario; safety: number; onHand: number }) {
  const W = 300, Hh = 120, H = f.stock.length;
  const max = Math.max(onHand, ...f.stock) * 1.08 || 1;
  const x = (i: number) => (i / (H - 1)) * W, y = (v: number) => Hh - 14 - (v / max) * (Hh - 24);
  const d = f.stock.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
  return (
    <div className="bg-ink-2 p-2.5">
      <div className="flex items-center gap-2 text-[11px]"><span className="w-2 h-2" style={{ background: f.color }} /><b className="truncate">{f.product}</b><span className="text-mute truncate">· {f.dc}</span>
        <span className={`ml-auto num ${f.stockoutDays ? 'text-stop' : 'text-go'}`}>{f.stockoutDays ? `${int(f.lostUnits)} lost` : 'no stockout'}</span></div>
      <svg viewBox={`0 0 ${W} ${Hh}`} className="w-full h-[120px] block mt-1">
        {sc.shocks.filter((s) => s.type !== 'commodity' && s.type !== 'fx').map((s) => (
          <rect key={s.id} x={x(Math.max(0, s.start))} width={Math.max(1, x(Math.min(H - 1, s.start + s.days)) - x(Math.max(0, s.start)))} y={4} height={Hh - 18} fill="var(--color-sign)" opacity={0.07} />
        ))}
        <line x1={0} x2={W} y1={y(onHand)} y2={y(onHand)} stroke="var(--color-line-2)" strokeDasharray="1 3" />
        <line x1={0} x2={W} y1={y(safety)} y2={y(safety)} stroke="var(--color-info)" strokeDasharray="4 3" opacity={0.7} />
        <line x1={0} x2={W} y1={y(0)} y2={y(0)} stroke="var(--color-line-2)" />
        {f.demand.map((dm, i) => (f.sold[i] < dm - 1e-6 ? <rect key={i} x={x(i)} y={y(0) + 2} width={Math.max(1, W / H)} height={8} fill="var(--color-stop)" /> : null))}
        <path d={d} fill="none" stroke={f.color} strokeWidth={2} />
        <text x={2} y={y(onHand) - 3} fontSize={8} fill="var(--color-mute)" fontFamily="var(--font-mono)">{int(onHand)}</text>
      </svg>
      <div className="flex justify-between num text-[10px] text-mute"><span>low {f.minCover.toFixed(0)} d cover</span>{f.firstStockout !== null && <span className="text-stop">out day {f.firstStockout}</span>}<span>{int(f.base)}/d</span></div>
    </div>
  );
}
