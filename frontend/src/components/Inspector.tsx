import { FlaskConical, X, MapPin, Waves, Wind, CloudRain } from 'lucide-react';
import type { Twin } from '../lib/types';
import type { Index } from '../lib/twin';
import { daysOfCover } from '../lib/twin';
import type { RiskParts } from '../lib/risk';
import type { NodeResilience } from '../lib/resilience';
import type { Exposure, NodeWx } from '../lib/signals';
import { HAZARD_LABEL } from '../lib/signals';
import { CHOKEPOINTS } from '../lib/geo';
import { KindIcon, Meter } from './ui';
import { KIND_LABEL, money, int, toneOf, colorOf } from '../lib/format';

interface Props {
  twin: Twin; idx: Index; base: Index; selected: string | null; onSelect: (id: string | null) => void;
  risk: Map<string, RiskParts>; res: NodeResilience[]; exposures: Exposure[]; wx: NodeWx[];
  closed: string[]; onToggleChoke: (id: string) => void; onStress: (nodeId: string) => void;
}

export default function Inspector(p: Props) {
  const n = p.selected ? p.idx.node.get(p.selected) : null;
  if (!n) return <Overview {...p} />;
  const r = p.risk.get(n.id);
  const rs = p.res.find((x) => x.id === n.id);
  const flows = p.twin.flows.filter((f) => f.path.includes(n.id));
  const ex = p.exposures.filter((e) => e.node.id === n.id);
  const w = p.wx.find((x) => x.id === n.id);
  const W = p.twin.params.weights;
  const parts: [string, number, number][] = r ? [['Geopolitical', r.geo, W.geo], ['Logistics', r.logistics, W.logistics], ['Live hazard', r.hazard, W.hazard], ['Weather', r.weather, W.weather]] : [];
  const tts = rs && Number.isFinite(rs.tts) ? rs.tts : null;

  return (
    <div className="p-3 space-y-4 animate-rise" key={n.id}>
      <div className="flex items-start gap-2">
        <div className="w-8 h-8 grid place-items-center bg-sign text-ink shrink-0"><KindIcon kind={n.kind} size={16} /></div>
        <div className="min-w-0 flex-1">
          <div className="label">{KIND_LABEL[n.kind]}{n.alternateFor ? ' · qualified alternate' : ''}</div>
          <div className="disp text-[22px] leading-none mt-0.5">{n.name}</div>
          <div className="text-[11px] text-chalk-dim mt-1 flex items-center gap-1"><MapPin size={11} />{n.city}, {n.country} · <span className="num">{n.lat.toFixed(2)}, {n.lon.toFixed(2)}</span></div>
        </div>
        <button className="btn-ghost btn !p-1" onClick={() => p.onSelect(null)} aria-label="Close"><X size={14} /></button>
      </div>

      {r && (
        <div>
          <div className="flex items-baseline justify-between">
            <div className="label">Composite risk</div>
            <div className={`disp text-[30px] ${toneOf(r.total)}`}>{r.total.toFixed(0)}</div>
          </div>
          <div className="space-y-1.5 mt-1.5">
            {parts.map(([k, v, wt]) => (
              <div key={k} className="grid grid-cols-[84px_1fr_70px] items-center gap-2 text-[11px]">
                <span className="text-chalk-dim">{k}</span><Meter value={v} /><span className="num text-right whitespace-nowrap">{v.toFixed(0)} <span className="text-mute">×{wt}</span></span>
              </div>
            ))}
          </div>
          <div className="num text-[10px] text-mute mt-1.5">structural {r.structural.toFixed(0)} (geo + logistics) · live lift +{(r.total - r.structural).toFixed(0)} (hazard + weather)</div>
          <ul className="mt-2 space-y-1 text-[11px] text-chalk-dim">{r.why.map((x) => <li key={x} className="flex gap-1.5"><span className="text-sign">▸</span>{x}</li>)}</ul>
        </div>
      )}

      {rs && n.kind !== 'customer' && (
        <div>
          <div className="label mb-1.5">Time to survive vs time to recover</div>
          <TtsBar tts={tts} ttr={rs.ttr} />
          <div className="text-[11px] text-chalk-dim mt-1.5">
            {tts === null ? 'Not on an active flow.' : rs.ttr > tts
              ? <>Recovery outlasts stock by <b className="text-stop">{(rs.ttr - tts).toFixed(0)} d</b>: {money(rs.lostRevenue)} revenue lost if it went down today.</>
              : <>Stock and buffers outlast recovery by <b className="text-go">{(tts - rs.ttr).toFixed(0)} d</b>.</>}
            {rs.divert && <> Diversion to {rs.divert} keeps {Math.round(p.twin.params.divertShare * 100)}% moving.</>}
          </div>
        </div>
      )}

      {flows.length > 0 && (
        <div>
          <div className="label mb-1.5">Flows through here</div>
          <div className="space-y-1">
            {flows.map((f) => { const pr = p.idx.product.get(f.sku)!; const dc = p.idx.node.get(f.path[f.path.length - 2]); return (
              <div key={f.id} className="flex items-center gap-2 text-[12px]">
                <span className="w-2 h-2" style={{ background: pr.color }} /><span className="truncate">{pr.name}</span>
                <span className="text-mute truncate">→ {dc?.city}</span>
                <span className="ml-auto num text-chalk-dim whitespace-nowrap">{int(f.demand)}/d · {daysOfCover(f).toFixed(0)} d cover</span>
              </div>); })}
          </div>
        </div>
      )}

      {w && w.days.length > 0 && (
        <div>
          <div className="label mb-1.5">7-day forecast</div>
          <div className="grid grid-cols-7 gap-px bg-line">
            {w.days.map((d) => (
              <div key={d.date} className="bg-ink-2 px-1 py-1.5 text-center" title={d.why.join(', ') || 'Calm'}>
                <div className="num text-[9px] text-mute">{new Date(d.date).toLocaleDateString('en-GB', { weekday: 'short' }).slice(0, 2).toUpperCase()}</div>
                <div className="h-1 my-1" style={{ background: d.score ? colorOf(d.score + 15) : 'var(--color-line-2)' }} />
                <div className="num text-[10px] flex items-center justify-center gap-0.5"><Wind size={9} />{d.gust.toFixed(0)}</div>
                {d.wave !== undefined ? <div className="num text-[10px] text-info flex items-center justify-center gap-0.5"><Waves size={9} />{d.wave.toFixed(1)}</div>
                  : <div className="num text-[10px] text-chalk-dim flex items-center justify-center gap-0.5"><CloudRain size={9} />{d.rain.toFixed(0)}</div>}
              </div>
            ))}
          </div>
          <div className="text-[10px] text-mute mt-1">Gusts km/h · {n.kind === 'port' ? 'max wave m' : 'rain mm'} · Open-Meteo</div>
        </div>
      )}

      {ex.length > 0 && (
        <div>
          <div className="label mb-1.5">Live hazards in reach</div>
          {ex.slice(0, 4).map((e) => (
            <a key={e.hazard.id} href={e.hazard.url} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-[12px] py-1 border-b border-line hover:text-sign">
              <span className="num text-[10px] px-1" style={{ background: e.hazard.level === 'red' ? 'var(--color-stop)' : 'var(--color-sign)', color: 'var(--color-ink)' }}>{e.hazard.type}</span>
              <span className="truncate">{HAZARD_LABEL[e.hazard.type]}: {e.hazard.title}</span><span className="ml-auto num text-chalk-dim">{Math.round(e.km)} km</span>
            </a>
          ))}
        </div>
      )}

      {n.kind !== 'customer' && !n.alternateFor && (
        <button className="btn btn-sign w-full justify-center" onClick={() => p.onStress(n.id)}><FlaskConical size={14} /> Stress-test a {n.ttr}-day outage</button>
      )}
    </div>
  );
}

export function TtsBar({ tts, ttr, max }: { tts: number | null; ttr: number; max?: number }) {
  const m = max ?? Math.max(ttr, tts ?? 0, 30) * 1.1;
  const t = tts ?? 0;
  return (
    <div className="relative h-5 bg-ink-3">
      <div className="absolute inset-y-0 left-0" style={{ width: `${(Math.min(t, m) / m) * 100}%`, background: 'var(--color-go)', opacity: 0.8 }} />
      {ttr > t && <div className="absolute inset-y-0 hatch" style={{ left: `${(t / m) * 100}%`, width: `${((Math.min(ttr, m) - t) / m) * 100}%`, backgroundImage: 'repeating-linear-gradient(-45deg, rgba(255,77,67,.9) 0 5px, transparent 5px 10px)' }} />}
      <div className="absolute inset-y-[-3px] w-[3px] bg-chalk" style={{ left: `calc(${(Math.min(ttr, m) / m) * 100}% - 1px)` }} />
      <div className="absolute inset-0 flex items-center justify-between px-1.5 num text-[10px] font-bold text-ink pointer-events-none">
        <span>TTS {tts === null ? '—' : t.toFixed(0)}</span><span className="text-chalk mix-blend-difference">TTR {ttr}</span>
      </div>
    </div>
  );
}

function Overview(p: Props) {
  const nodes = p.twin.nodes.filter((n) => n.kind !== 'customer' && !n.alternateFor);
  const revDay = p.twin.flows.reduce((a, f) => a + f.demand * (p.idx.product.get(f.sku)?.price ?? 0), 0);
  const top = nodes.map((n) => ({ n, r: p.risk.get(n.id)?.total ?? 0 })).sort((a, b) => b.r - a.r).slice(0, 6);
  const gaps = p.res.filter((r) => r.lostRevenue > 0);
  const usedChokes = new Set(p.base.lanes.flatMap((l) => l.route?.via ?? []));
  return (
    <div className="p-3 space-y-4">
      <div className="grid grid-cols-2 gap-2">
        <div className="panel !bg-ink px-2.5 py-2"><div className="label">Revenue / day</div><div className="disp text-[24px] mt-1">{money(revDay)}</div></div>
        <div className="panel !bg-ink px-2.5 py-2"><div className="label">TTS &lt; TTR</div><div className={`disp text-[24px] mt-1 ${gaps.length ? 'text-stop' : 'text-go'}`}>{gaps.length} node{gaps.length === 1 ? '' : 's'}</div></div>
      </div>
      <div>
        <div className="label mb-1.5">Highest composite risk</div>
        {top.map(({ n, r }) => (
          <button key={n.id} onClick={() => p.onSelect(n.id)} className="w-full grid grid-cols-[16px_1fr_70px_28px] items-center gap-2 py-1.5 text-left text-[12px] border-b border-line hover:bg-ink-3">
            <span className="text-chalk-dim"><KindIcon kind={n.kind} size={12} /></span><span className="truncate">{n.name} <span className="text-mute">· {n.country}</span></span>
            <Meter value={r} /><span className={`num text-right ${toneOf(r)}`}>{r.toFixed(0)}</span>
          </button>
        ))}
      </div>
      <div>
        <div className="label mb-1.5">Chokepoints · click to close now</div>
        <div className="flex flex-wrap gap-1.5">
          {CHOKEPOINTS.map((c) => (
            <button key={c.id} className="chip" data-on={p.closed.includes(c.id)} onClick={() => p.onToggleChoke(c.id)} title={c.note}
              style={p.closed.includes(c.id) ? { background: 'var(--color-stop)', borderColor: 'var(--color-stop)' } : usedChokes.has(c.id) ? { borderColor: 'var(--color-sign)', color: 'var(--color-chalk)' } : undefined}>
              {c.name.split(' / ')[0]}
            </button>
          ))}
        </div>
        <div className="text-[11px] text-mute mt-1.5">Yellow = on a lane today. Closing one reroutes lanes on the map and the departures board.</div>
      </div>
      <div className="text-[11px] text-chalk-dim leading-relaxed border-l-2 border-sign pl-2">
        Pick any node on the map for its risk breakdown, TTS/TTR and forecast. Switch to <b>Lines</b> for the metro schematic and blast radius.
      </div>
    </div>
  );
}
