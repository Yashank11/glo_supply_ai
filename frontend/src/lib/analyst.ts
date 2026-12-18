// Local analyst: answers questions from the twin itself (no LLM needed). Every number it quotes
// comes from the same routing / resilience / simulation code the rest of the app uses.
import type { Twin, Scenario, Shock } from './types';
import type { Index } from './twin';
import { daysOfCover, flowLanes } from './twin';
import type { NodeResilience } from './resilience';
import type { RiskParts } from './risk';
import { concentration } from './risk';
import type { Exposure, NodeWx, News } from './signals';
import { HAZARD_LABEL } from './signals';
import { CHOKEPOINTS } from './geo';
import { simulate, usd, uid } from './sim';

export interface Ctx {
  twin: Twin; idx: Index; res: NodeResilience[]; risk: Map<string, RiskParts>;
  exposures: Exposure[]; wx: NodeWx[]; news: News[];
}
export interface Answer { text: string; scenario?: Scenario; nodes?: string[] }

const days = (q: string) => {
  const m = q.match(/(\d+(?:\.\d+)?)\s*(d\b|day|days|wk|week|weeks|month|months)/i);
  if (!m) return null;
  const n = parseFloat(m[1]);
  return /w/i.test(m[2]) ? n * 7 : /month/i.test(m[2]) ? n * 30 : n;
};
const pct = (q: string) => { const m = q.match(/([+-]?\d+(?:\.\d+)?)\s*%/); return m ? parseFloat(m[1]) : null; };
const f0 = (n: number) => Math.round(n).toLocaleString();

function runShock(ctx: Ctx, name: string, shocks: Omit<Shock, 'id'>[]): Answer {
  const sc: Scenario = { id: uid(), name, horizon: 120, shocks: shocks.map((s) => ({ ...s, id: uid() })) };
  const r = simulate(ctx.twin, sc, ctx.idx);
  const hit = r.flows.filter((f) => f.hit);
  const lines = [`**${name}**: ${usd(r.totals.total)} total impact over ${r.horizon} days (lost margin ${usd(r.totals.lostMargin)}, extra freight ${usd(r.totals.freightExtra)}${r.totals.costImpact ? `, cost shock ${usd(r.totals.costImpact)}` : ''}).`];
  for (const l of r.lanes) lines.push(`- ${ctx.idx.node.get(l.from)?.city} → ${ctx.idx.node.get(l.to)?.city}: ${l.blocked ? 'no open route' : `${l.base.toFixed(1)} → ${l.worst.toFixed(1)} days${l.via.includes('cape') ? ' via the Cape' : ''}`}`);
  for (const f of hit) lines.push(`- ${f.product} at ${f.dc}: ${f.firstStockout === null ? `no stockout (lowest cover ${f.minCover.toFixed(0)} d)` : `stocks out on day ${f.firstStockout} for ${f.stockoutDays} d, ${f0(f.lostUnits)} units lost`}`);
  if (!hit.length && !r.totals.costImpact) lines.push('- No flow in the twin is touched.');
  const top = r.recs[0];
  if (top && top.kind !== 'ok') lines.push(`Best move: **${top.title}**. ${top.detail}`);
  else lines.push('Buffers and stock absorb it.');
  return { text: lines.join('\n'), scenario: sc };
}

export function ask(qRaw: string, ctx: Ctx): Answer {
  const q = qRaw.toLowerCase();
  const { twin, idx } = ctx;

  // what-if: chokepoint
  const cp = CHOKEPOINTS.find((c) => q.includes(c.id.replace('_', ' ')) || q.includes(c.name.toLowerCase()) || q.includes(c.name.split(' ')[0].toLowerCase()) && /canal|strait|sea|close|block|shut/.test(q));
  if (cp && /close|closure|block|shut|what if|if |attack|drought|war/.test(q)) {
    const d = days(q) ?? 60;
    return runShock(ctx, `${cp.name} closed ${d} d`, [{ type: 'chokepoint', target: cp.id, start: 0, days: d, pct: 0 }]);
  }
  // what-if: node outage
  const short = (n: { name: string }) => n.name.toLowerCase().replace(/^port( of)? /, '').split(/[ -]/)[0];
  const prefer = /port|harbou?r|terminal/.test(q) ? 'port' : /plant|factory|assembly/.test(q) ? 'factory' : /dc|warehouse|hub|distribution/.test(q) ? 'warehouse' : null;
  const node = twin.nodes.find((n) => q.includes(n.name.toLowerCase()))
    ?? twin.nodes.find((n) => q.includes(n.id.toLowerCase()))
    ?? twin.nodes.filter((n) => n.kind !== 'customer' && short(n).length > 3 && q.includes(short(n)))
      .sort((a, b) => Number(b.kind === prefer) - Number(a.kind === prefer) || Number(!!a.alternateFor) - Number(!!b.alternateFor))[0];
  if (node && /down|outage|fire|strike|lose|loss|offline|shut|what if|if |quake|flood|lockdown|closed/.test(q)) {
    const d = days(q) ?? node.ttr;
    return { ...runShock(ctx, `${node.name} down ${d} d`, [{ type: 'node', target: node.id, start: 0, days: d, pct: 0 }]), nodes: [node.id] };
  }
  // what-if: commodity
  const mats = [...new Set(twin.products.flatMap((p) => p.materials.map((m) => m.name)))];
  const mat = mats.find((m) => q.includes(m) || (m === 'aluminum' && q.includes('aluminium')));
  if (mat) {
    const p = pct(q) ?? 30;
    return runShock(ctx, `${mat} ${p > 0 ? '+' : ''}${p}%`, [{ type: 'commodity', target: mat, start: 0, days: 120, pct: p }]);
  }
  // what-if: demand
  if (/demand|surge|spike|promo|launch/.test(q)) {
    const sku = twin.products.find((p) => q.includes(p.sku.toLowerCase()) || q.includes(p.name.toLowerCase().split(' ')[0]))?.sku ?? '*';
    const p = pct(q) ?? 30, d = days(q) ?? 30;
    return runShock(ctx, `Demand ${sku === '*' ? 'all SKUs' : sku} +${p}% for ${d} d`, [{ type: 'demand', target: sku, start: 0, days: d, pct: p }]);
  }
  // resilience
  if (/single point|weak|bottleneck|ttr|tts|surviv|recover|resilien|fragile|critical/.test(q)) {
    const bad = ctx.res.filter((r) => r.lostRevenue > 0).slice(0, 5);
    const lines = ['**Time-to-Survive vs Time-to-Recover**: where recovery outlasts the stock and buffers that keep customers served:'];
    for (const r of bad) lines.push(`- **${r.name}**: survives ${r.tts.toFixed(0)} d, needs ${r.ttr} d to recover → ${usd(r.lostRevenue)} revenue lost (limiting flow: ${r.limiting})`);
    if (!bad.length) lines.push('- Every node recovers before stock runs out.');
    const ok = ctx.res.filter((r) => r.lostRevenue === 0 && r.divert);
    if (ok.length) lines.push(`Diversion protects ${ok.map((r) => r.name).join(', ')}.`);
    return { text: lines.join('\n'), nodes: bad.map((b) => b.id) };
  }
  // risk ranking
  if (/risk|riskiest|danger|exposed|score/.test(q)) {
    const rank = [...ctx.risk.entries()].map(([id, r]) => ({ n: idx.node.get(id)!, r })).filter((x) => x.n && x.n.kind !== 'customer').sort((a, b) => b.r.total - a.r.total).slice(0, 5);
    const lines = ['**Highest composite risk** (geo · logistics · hazard · weather):'];
    for (const { n, r } of rank) lines.push(`- **${n.name}** ${r.total.toFixed(0)}: geo ${r.geo.toFixed(0)}, logistics ${r.logistics.toFixed(0)}, hazard ${r.hazard}, weather ${r.weather}. ${r.why[1] ?? r.why[0]}`);
    return { text: lines.join('\n'), nodes: rank.map((x) => x.n.id) };
  }
  // hazards & weather
  if (/quake|earthquake|storm|typhoon|cyclone|hurricane|flood|hazard|weather|wind|wave|volcano|fire/.test(q)) {
    const lines: string[] = [];
    const ex = ctx.exposures.slice(0, 6);
    lines.push(ex.length ? '**Live hazards within reach of the network:**' : 'No live USGS or GDACS hazard is within reach of any node right now.');
    for (const e of ex) lines.push(`- ${HAZARD_LABEL[e.hazard.type]} · ${e.hazard.title}: ${Math.round(e.km)} km from ${e.node.name} (score ${e.score})`);
    const wx = ctx.wx.filter((w) => w.score > 0).sort((a, b) => b.score - a.score).slice(0, 5);
    if (wx.length) { lines.push('**3-day weather watch:**'); for (const w of wx) { const d = [...w.days.slice(0, 3)].sort((a, b) => b.score - a.score)[0]; lines.push(`- ${idx.node.get(w.id)?.name}: ${d.date}, ${d.why.join(', ')}`); } }
    else lines.push('No node has disruptive gusts, heavy rain or high seas in the next 3 days.');
    return { text: lines.join('\n'), nodes: [...ex.map((e) => e.node.id), ...wx.map((w) => w.id)] };
  }
  if (/news|headline|gdelt|happening/.test(q)) {
    const n = ctx.news.slice(0, 6);
    if (!n.length) return { text: 'No network-relevant headlines loaded yet. Open Signals and refresh the news feed (GDELT allows one request every few seconds).' };
    return { text: ['**Recent headlines touching the network:**', ...n.map((x) => `- [${x.tag}] ${x.title} (${x.domain})`)].join('\n') };
  }
  if (/stock|cover|inventory|on hand|days of/.test(q)) {
    const lines = ['**Days of cover at each DC:**'];
    for (const f of twin.flows) { const p = idx.product.get(f.sku)!; lines.push(`- ${p.name} at ${idx.node.get(f.path[f.path.length - 2])?.name}: ${daysOfCover(f).toFixed(0)} d (${f0(f.onHand)} units, safety ${f0(f.safety)})`); }
    return { text: lines.join('\n') };
  }
  if (/lead time|transit|route|lane|ship|how long/.test(q)) {
    const lines = ['**Ocean lanes on today\'s routing:**'];
    for (const l of idx.lanes.filter((x) => x.mode === 'ocean')) lines.push(`- ${idx.node.get(l.from)?.city} → ${idx.node.get(l.to)?.city}: ${l.transit.toFixed(1)} d, ${f0(l.route?.nm ?? 0)} nm${l.route?.via.length ? ` via ${l.route.via.map((v) => CHOKEPOINTS.find((c) => c.id === v)?.name ?? 'Cape').join(', ')}` : ''}`);
    for (const f of twin.flows) lines.push(`- ${idx.product.get(f.sku)?.name} end-to-end: ${flowLanes(f, idx).reduce((a, l) => a + l.transit, 0).toFixed(0)} d`);
    return { text: lines.join('\n') };
  }
  if (/concentrat|hhi|diversif|country|depend/.test(q)) {
    const c = concentration(twin);
    return { text: [`**Supplier spend concentration** HHI ${c.hhi.toLocaleString()} (${c.hhi > 2500 ? 'highly concentrated' : c.hhi > 1500 ? 'moderately concentrated' : 'diversified'}):`, ...c.shares.map((s) => `- ${s.country}: ${(s.share * 100).toFixed(0)}%`)].join('\n') };
  }
  // overview
  const worst = ctx.res.find((r) => r.lostRevenue > 0);
  const rank = [...ctx.risk.entries()].sort((a, b) => b[1].total - a[1].total)[0];
  return {
    text: [
      `**${twin.name}**: ${twin.nodes.length} nodes, ${twin.lanes.length} lanes, ${twin.flows.length} flows, ${usd(twin.flows.reduce((a, f) => a + f.demand * (idx.product.get(f.sku)?.price ?? 0), 0))} revenue a day.`,
      worst ? `- Biggest TTS/TTR gap: **${worst.name}** (survives ${worst.tts.toFixed(0)} d, recovers in ${worst.ttr} d).` : '- No TTS/TTR gap.',
      rank ? `- Highest risk node: **${idx.node.get(rank[0])?.name}** (${rank[1].total.toFixed(0)}).` : '',
      ctx.exposures[0] ? `- Closest live hazard: ${ctx.exposures[0].hazard.title}, ${Math.round(ctx.exposures[0].km)} km from ${ctx.exposures[0].node.name}.` : '- No live hazard near the network.',
      'Try: *"What if the Red Sea closes for 90 days?"*, *"TSMC down 6 weeks"*, *"lithium +50%"*, *"weakest link"*, *"riskiest nodes"*, *"weather"*.',
    ].filter(Boolean).join('\n'),
  };
}
