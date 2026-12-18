import { RefreshCw, ExternalLink, FlaskConical, Newspaper } from 'lucide-react';
import type { Twin, Scenario, Shock } from '../lib/types';
import type { Hazard, Exposure, NodeWx, News } from '../lib/signals';
import { HAZARD_LABEL } from '../lib/signals';
import { CHOKEPOINTS } from '../lib/geo';
import { uid } from '../lib/sim';
import { Sec, KindIcon } from './ui';
import { colorOf, money } from '../lib/format';

export type FeedKey = 'hazards' | 'weather' | 'news' | 'fx' | 'backend';
export interface Feed { state: 'idle' | 'loading' | 'ok' | 'error'; at?: number; note?: string }

const OUTAGE: Record<string, number> = { EQ: 30, TC: 5, FL: 10, VO: 14, WF: 7, DR: 30, Earthquake: 30, Storm: 5, Flood: 10, Strike: 7, Fire: 21, Conflict: 30, Cyber: 10, Congestion: 5, Shortage: 21, Sanctions: 45, Tariff: 0, News: 7 };
const ago = (t?: number) => (t ? `${Math.max(0, Math.round((Date.now() - t) / 60000))} min ago` : '');

function newsToScenario(n: News, twin: Twin): Scenario | null {
  const t = n.title.toLowerCase();
  const cp = CHOKEPOINTS.find((c) => t.includes(c.name.toLowerCase().split(' / ')[0]) || (c.id === 'red_sea' && /houthi|bab.el/.test(t)));
  const shocks: Shock[] = [];
  if (cp) shocks.push({ id: uid(), type: 'chokepoint', target: cp.id, start: 0, days: 30, pct: 0 });
  const node = twin.nodes.find((x) => n.nodes.includes(x.id) && x.kind !== 'customer' && !x.alternateFor);
  if (!cp && node && (OUTAGE[n.tag] ?? 0) > 0) shocks.push({ id: uid(), type: 'node', target: node.id, start: 0, days: OUTAGE[n.tag] ?? 7, pct: 0 });
  if (!shocks.length && n.tag === 'Tariff') {
    const cur = node?.currency ?? twin.nodes.find((x) => x.currency === 'CNY')?.currency;
    if (cur) shocks.push({ id: uid(), type: 'fx', target: cur, start: 0, days: 120, pct: 10 });
  }
  return shocks.length ? { id: uid(), name: `News: ${n.title.slice(0, 48)}`, horizon: 120, shocks } : null;
}

export default function Signals({ twin, hazards, exposures, wx, news, fx, feeds, refresh, onScenario, onSelect }: {
  twin: Twin; hazards: Hazard[]; exposures: Exposure[]; wx: NodeWx[]; news: News[]; fx: Record<string, number> | null;
  feeds: Record<FeedKey, Feed>; refresh: (k: FeedKey) => void; onScenario: (s: Scenario) => void; onSelect: (id: string) => void;
}) {
  const nodes = twin.nodes.filter((n) => n.kind !== 'customer');
  const wxMap = new Map(wx.map((w) => [w.id, w]));
  const dates = wx[0]?.days.map((d) => d.date) ?? [];
  const counts = hazards.reduce<Record<string, number>>((a, h) => ((a[h.type] = (a[h.type] ?? 0) + 1), a), {});
  const currencies = [...new Set(twin.nodes.map((n) => n.currency).filter(Boolean) as string[])];
  const spend = (cur: string) => twin.flows.reduce((a, f) => {
    const p = twin.products.find((x) => x.sku === f.sku)!;
    return a + p.costShares.filter((c) => twin.nodes.find((n) => n.id === c.node)?.currency === cur).reduce((s, c) => s + c.share * p.cost * f.demand, 0);
  }, 0);

  const head = (k: FeedKey, label: string) => (
    <div className="flex items-center gap-2">
      <span className="label hidden sm:inline">{feeds[k].state === 'loading' ? 'loading…' : feeds[k].state === 'error' ? <span className="text-stop">{feeds[k].note ?? 'offline'}</span> : feeds[k].note ?? ago(feeds[k].at)}</span>
      <button className="btn btn-ghost !p-1" onClick={() => refresh(k)} aria-label={`Refresh ${label}`} disabled={feeds[k].state === 'loading'}><RefreshCw size={12} className={feeds[k].state === 'loading' ? 'animate-spin' : ''} /></button>
    </div>
  );

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] xl:grid-cols-2 gap-3 min-h-0">
      <Sec no="S1" title="Hazards in reach" right={head('hazards', 'hazards')}>
        <div className="px-3 pt-2 flex flex-wrap gap-1.5">
          {Object.entries(counts).map(([t, c]) => <span key={t} className="chip !cursor-default">{HAZARD_LABEL[t as keyof typeof HAZARD_LABEL]} {c}</span>)}
          {!hazards.length && <span className="text-[11px] text-mute">No hazards loaded.</span>}
        </div>
        <div className="p-3 space-y-0">
          {exposures.length === 0 && <div className="text-[12px] text-chalk-dim py-2">None of the {hazards.length} live USGS (M4.5+, 7 days) and GDACS (orange/red) events is within reach of a node.</div>}
          {exposures.slice(0, 12).map((e) => (
            <div key={`${e.hazard.id}-${e.node.id}`} className="grid grid-cols-[34px_1fr_auto] items-center gap-2 py-1.5 border-b border-line text-[12px]">
              <span className="num text-[10px] text-center py-0.5 font-bold" style={{ background: e.hazard.level === 'red' ? 'var(--color-stop)' : e.hazard.level === 'orange' ? 'var(--color-sign)' : 'var(--color-line-2)', color: 'var(--color-ink)' }}>{e.score}</span>
              <div className="min-w-0">
                <div className="truncate">{e.hazard.title} {e.hazard.url && <a href={e.hazard.url} target="_blank" rel="noreferrer" className="inline-block text-mute hover:text-sign align-middle"><ExternalLink size={11} /></a>}</div>
                <button className="text-[11px] text-chalk-dim hover:text-sign" onClick={() => onSelect(e.node.id)}>{Math.round(e.km)} km from {e.node.name} · {e.hazard.source}</button>
              </div>
              {e.node.kind !== 'customer' && !e.node.alternateFor && (
                <button className="btn !py-1 !px-1.5" title="Stress-test an outage at this node" onClick={() => onScenario({ id: uid(), name: `${HAZARD_LABEL[e.hazard.type]} at ${e.node.city}`, horizon: 120, shocks: [{ id: uid(), type: 'node', target: e.node.id, start: 0, days: OUTAGE[e.hazard.type] ?? 10, pct: 0 }] })}><FlaskConical size={12} /></button>
              )}
            </div>
          ))}
          <div className="text-[10px] text-mute mt-2">Reach: quakes 100 km × 2^(M−5); cyclones 600–800 km; floods 300; volcanoes 150; wildfires 120; droughts 900. Score falls with distance.</div>
        </div>
      </Sec>

      <Sec no="S2" title="7-day weather & sea state" right={head('weather', 'weather')}>
        <div className="overflow-x-auto p-3">
          <table className="w-full text-[11px] border-separate border-spacing-[2px]">
            <thead><tr><th className="label text-left font-normal">Node</th>{dates.map((d) => <th key={d} className="label font-normal">{new Date(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' })}</th>)}</tr></thead>
            <tbody>
              {nodes.filter((n) => wxMap.has(n.id)).map((n) => (
                <tr key={n.id}>
                  <td className="whitespace-nowrap pr-2"><button className="flex items-center gap-1.5 hover:text-sign" onClick={() => onSelect(n.id)}><span className="text-mute"><KindIcon kind={n.kind} size={11} /></span><span className="max-w-[150px] truncate">{n.name}</span></button></td>
                  {wxMap.get(n.id)!.days.map((d) => (
                    <td key={d.date} title={d.why.join(', ') || `gusts ${d.gust.toFixed(0)} km/h, rain ${d.rain.toFixed(0)} mm${d.wave !== undefined ? `, waves ${d.wave.toFixed(1)} m` : ''}`}
                      className="text-center num py-1" style={{ background: d.score ? colorOf(d.score + 15) : 'var(--color-ink-3)', color: d.score ? 'var(--color-ink)' : 'var(--color-chalk-dim)', opacity: d.score ? 0.35 + d.score / 150 : 1 }}>
                      {d.wave !== undefined ? `${d.wave.toFixed(1)}m` : d.gust.toFixed(0)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {!wx.length && <div className="text-[12px] text-mute">Forecast not loaded.</div>}
          <div className="text-[10px] text-mute mt-2">Cells: max gust km/h (ports: max wave height). Watch / disrupt / severe at gusts 70 / 85 / 100 km/h, waves 3.5 / 5 / 7 m, rain 60 / 120 mm. Open-Meteo forecast + marine APIs.</div>
        </div>
      </Sec>

      <Sec no="S3" title="Network news (GDELT, 7 days)" right={head('news', 'news')}>
        <div className="p-3">
          {news.length === 0 && <div className="text-[12px] text-chalk-dim py-2 flex items-center gap-2"><Newspaper size={14} />{feeds.news.state === 'error' ? 'GDELT did not answer (it rate-limits to one request every few seconds). Try refresh.' : 'No matching headlines yet.'}</div>}
          {news.slice(0, 14).map((n) => {
            const sc = newsToScenario(n, twin);
            return (
              <div key={n.url} className="grid grid-cols-[72px_1fr_auto] items-start gap-2 py-1.5 border-b border-line text-[12px]">
                <span className="chip !cursor-default justify-center" style={n.tag !== 'News' ? { borderColor: 'var(--color-sign)', color: 'var(--color-sign)' } : undefined}>{n.tag}</span>
                <div className="min-w-0">
                  <a href={n.url} target="_blank" rel="noreferrer" className="hover:text-sign line-clamp-2">{n.title}</a>
                  <div className="text-[10px] text-mute num mt-0.5">{n.domain} · {n.seen.slice(0, 4)}-{n.seen.slice(4, 6)}-{n.seen.slice(6, 8)}{n.nodes.length ? ` · ${n.nodes.map((id) => twin.nodes.find((x) => x.id === id)?.city).filter(Boolean).slice(0, 3).join(', ')}` : ''}</div>
                </div>
                {sc ? <button className="btn !py-1 !px-1.5" title="Turn this headline into a scenario" onClick={() => onScenario(sc)}><FlaskConical size={12} /></button> : <span />}
              </div>
            );
          })}
        </div>
      </Sec>

      <Sec no="S4" title="FX exposure" right={head('fx', 'FX')}>
        <table className="tbl">
          <thead><tr><th>Currency</th><th className="text-right">per USD</th><th className="text-right">Spend / day</th><th className="text-right">+5% costs / qtr</th><th /></tr></thead>
          <tbody>
            {currencies.map((c) => {
              const s = spend(c);
              return (
                <tr key={c}>
                  <td className="num font-bold text-sign">{c}</td>
                  <td className="text-right num">{fx?.[c] ? fx[c].toLocaleString('en-US', { maximumFractionDigits: 3 }) : '—'}</td>
                  <td className="text-right num">{money(s)}</td>
                  <td className="text-right num">{money(s * 0.05 * 90 * (1 - twin.params.passThrough))}</td>
                  <td className="text-right">{s > 0 && <button className="btn !py-1 !px-1.5" title={`Stress-test ${c} +8%`} onClick={() => onScenario({ id: uid(), name: `${c} +8% vs USD`, horizon: 120, shocks: [{ id: uid(), type: 'fx', target: c, start: 0, days: 120, pct: 8 }] })}><FlaskConical size={12} /></button>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="text-[10px] text-mute px-3 py-2">Spend in a currency = cost share paid to nodes billing in it. Rates: open.er-api.com, daily.</div>
      </Sec>
    </div>
  );
}
