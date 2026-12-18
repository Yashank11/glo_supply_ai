import { Printer, X } from 'lucide-react';
import type { Twin, Scenario } from '../lib/types';
import type { Index } from '../lib/twin';
import type { SimResult } from '../lib/sim';
import { shockLabel } from '../lib/sim';
import type { NodeResilience } from '../lib/resilience';
import type { RiskParts } from '../lib/risk';
import { concentration } from '../lib/risk';
import type { Exposure, NodeWx, News } from '../lib/signals';
import { CREATOR } from '../config/creator';
import { money, int } from '../lib/format';
import { Logo } from './Chrome';

interface Props {
  twin: Twin; idx: Index; res: NodeResilience[]; risk: Map<string, RiskParts>; scenario: Scenario; result: SimResult;
  exposures: Exposure[]; wx: NodeWx[]; news: News[]; onClose: () => void;
}

const H = ({ children }: { children: string }) => <h3 className="font-extrabold uppercase tracking-wider text-[11px] border-b-2 border-ink pb-1 mb-2">{children}</h3>;

export default function Brief(p: Props) {
  const date = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const revDay = p.twin.flows.reduce((a, f) => a + f.demand * (p.idx.product.get(f.sku)?.price ?? 0), 0);
  const conc = concentration(p.twin);
  const gaps = p.res.filter((r) => r.lostRevenue > 0).slice(0, 5);
  const top = [...p.risk.entries()].map(([id, r]) => ({ n: p.idx.node.get(id)!, r })).filter((x) => x.n && x.n.kind !== 'customer' && !x.n.alternateFor).sort((a, b) => b.r.total - a.r.total).slice(0, 5);
  const wxWatch = p.wx.filter((w) => w.score >= 35).sort((a, b) => b.score - a.score).slice(0, 4);
  const r = p.result;

  return (
    <div id="brief-print" className="fixed inset-0 z-50 bg-black/75 overflow-y-auto p-3 sm:p-8" onClick={p.onClose}>
      <div className="no-print max-w-[820px] mx-auto flex justify-end gap-2 mb-2" onClick={(e) => e.stopPropagation()}>
        <button className="btn btn-sign" onClick={() => window.print()}><Printer size={13} /> Print / save PDF</button>
        <button className="btn" onClick={p.onClose}><X size={13} /> Close</button>
      </div>
      <article className="max-w-[820px] mx-auto bg-[#f6f5ef] text-[#111] p-8 sm:p-10 text-[12px] leading-relaxed shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <header className="flex items-start gap-3 border-b-4 border-[#111] pb-3">
          <Logo size={34} />
          <div className="flex-1">
            <div className="disp text-[30px]">Executive brief</div>
            <div className="text-[12px]">{p.twin.name} · {date}</div>
          </div>
          <div className="text-right text-[11px] num">SupplyTwin<br />digital twin</div>
        </header>

        <section className="grid grid-cols-4 gap-3 my-5 print-keep">
          {[['Revenue / day', money(revDay)], ['Nodes · flows', `${p.twin.nodes.length} · ${p.twin.flows.length}`], ['TTS < TTR', `${gaps.length} nodes`], ['Spend HHI', conc.hhi.toLocaleString()]].map(([k, v]) => (
            <div key={k} className="border border-[#bbb] p-2"><div className="text-[9px] uppercase tracking-widest text-[#555] num">{k}</div><div className="disp text-[22px] mt-1">{v}</div></div>
          ))}
        </section>

        <section className="mb-5 print-keep">
          <H>{`Stress test: ${p.scenario.name || 'Untitled'}`}</H>
          <p className="mb-2">{p.scenario.shocks.map((s) => `${shockLabel(s, p.twin.nodes)} (day ${s.start}, ${s.days} d)`).join('; ') || 'No shocks (baseline).'} Horizon {r.horizon} days.</p>
          <table className="w-full text-[11px] mb-2"><tbody>
            {[['Total impact', money(r.totals.total)], ['Revenue lost', `${money(r.totals.lostRevenue)} (${int(r.totals.lostUnits)} units)`], ['Margin lost', money(r.totals.lostMargin)], ['Extra freight', money(r.totals.freightExtra)], ['Cost shock after pass-through', money(r.totals.costImpact)]].map(([k, v]) => (
              <tr key={k} className="border-b border-[#ddd]"><td className="py-1">{k}</td><td className="py-1 text-right num font-bold">{v}</td></tr>
            ))}
          </tbody></table>
          {r.flows.filter((f) => f.hit).map((f) => (
            <div key={f.id}>• <b>{f.product}</b> at {f.dc}: {f.firstStockout === null ? `no stockout, lowest cover ${f.minCover.toFixed(0)} days` : `stocks out on day ${f.firstStockout} for ${f.stockoutDays} days`}.</div>
          ))}
          <div className="mt-2 font-bold">Recommended moves</div>
          {r.recs.slice(0, 4).map((x, i) => <div key={i}>{i + 1}. <b>{x.title}</b>. {x.detail}</div>)}
        </section>

        <section className="grid grid-cols-2 gap-6 mb-5 print-keep">
          <div>
            <H>Weakest links (TTR &gt; TTS)</H>
            {gaps.length ? gaps.map((g) => <div key={g.id}>• <b>{g.name}</b>: survives {g.tts.toFixed(0)} d, recovers in {g.ttr} d · {money(g.lostRevenue)}</div>) : <div>Every node recovers before stock runs out.</div>}
          </div>
          <div>
            <H>Highest composite risk</H>
            {top.map(({ n, r: x }) => <div key={n.id}>• <b>{n.name}</b> ({n.country}): {x.total.toFixed(0)} · geo {x.geo.toFixed(0)}, logistics {x.logistics.toFixed(0)}, hazard {x.hazard}, weather {x.weather}</div>)}
          </div>
        </section>

        <section className="mb-5 print-keep">
          <H>Live signals</H>
          {p.exposures.slice(0, 4).map((e) => <div key={`${e.hazard.id}-${e.node.id}`}>• {e.hazard.title}: {Math.round(e.km)} km from {e.node.name} (score {e.score})</div>)}
          {!p.exposures.length && <div>• No live USGS / GDACS hazard within reach of the network.</div>}
          {wxWatch.map((w) => { const d = [...w.days.slice(0, 3)].sort((a, b) => b.score - a.score)[0]; return <div key={w.id}>• Weather at {p.idx.node.get(w.id)?.name}, {d.date}: {d.why.join(', ')}</div>; })}
          {p.news.slice(0, 3).map((n) => <div key={n.url}>• [{n.tag}] {n.title} ({n.domain})</div>)}
          <div className="mt-1">• Supplier spend by country: {conc.shares.map((s) => `${s.country} ${(s.share * 100).toFixed(0)}%`).join(', ')}.</div>
        </section>

        <section className="text-[10px] text-[#444] print-keep">
          <H>Method</H>
          Ocean transit from Dijkstra routing over a sea-lane graph at {p.twin.params.speedKn} kn. Stress test simulates daily batches with time-varying routes, node outages absorbed by downstream buffers, {Math.round(p.twin.params.divertShare * 100)}% port diversion, {Math.round(p.twin.params.backorder * 100)}% backorders and +{Math.round(p.twin.params.recoverySurge * 100)}% recovery surge. Country risk: World Bank WGI Political Stability and LPI plus analyst overlays. Hazards: USGS, GDACS. Weather: Open-Meteo. News: GDELT.
        </section>

        <footer className="mt-6 pt-3 border-t-2 border-[#111] flex flex-wrap justify-between gap-2 text-[10.5px]">
          <span>Prepared with SupplyTwin · built by <b>{CREATOR.name}</b></span>
          <span className="num">{CREATOR.email} · {CREATOR.github.replace('https://', '')} · {CREATOR.linkedin.replace('https://www.', '')}</span>
        </footer>
      </article>
    </div>
  );
}
