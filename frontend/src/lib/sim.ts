// Time-phased stress test. Every day of the horizon, each flow's DC receives the batches that
// left the first node earlier, after travelling every lane on that day's sea routes. Closing a
// chokepoint stretches the pipeline, which opens a supply gap and later an overlap surge.
// Node outages cut arrivals once downstream buffers run dry; afterwards the node recovers at
// (1 + recoverySurge) of its plan rate. Demand, commodity and FX shocks act on top of that.
import type { Twin, Scenario, Shock, Flow, TwinNode } from './types';
import { buildIndex, dcIndex, downstreamOf, leadTime, type Index } from './twin';
import { CHOKEPOINTS } from './geo';

export const ALT_RAMP = 30; // days to ramp a pre-qualified alternate supplier
const HOLDING = 0.25; // annual inventory holding cost, share of unit cost

export interface FlowSim {
  id: string; sku: string; product: string; dc: string; color: string; base: number;
  stock: number[]; demand: number[]; sold: number[]; arrivals: number[];
  lostUnits: number; delayedUnits: number; shortUnits: number; backlogEnd: number;
  lostRevenue: number; lostMargin: number;
  firstStockout: number | null; stockoutDays: number; minCover: number; peakDeficit: number;
  hit: boolean; causes: string[]; logistic: boolean; supply: boolean;
}
export interface Rec { kind: 'air' | 'alt' | 'stock' | 'divert' | 'hedge' | 'expedite' | 'ok'; title: string; detail: string; cost?: number; saves?: number; /** helps the next event, not this one */ later?: boolean }
export interface LaneImpact { lane: string; from: string; to: string; base: number; worst: number; via: string[]; blocked: boolean }
export interface SimResult {
  horizon: number;
  flows: FlowSim[];
  daily: { lostRevenue: number; fill: number }[];
  totals: { lostUnits: number; delayedUnits: number; lostRevenue: number; lostMargin: number; freightExtra: number; costImpact: number; total: number };
  lanes: LaneImpact[];
  notes: string[];
  recs: Rec[];
}

const active = (s: Shock, t: number) => t >= s.start && t < s.start + s.days;
const overlap = (s: Shock, h: number) => Math.max(0, Math.min(h, s.start + s.days) - Math.max(0, s.start));
const usd = (n: number) => (Math.abs(n) >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : Math.abs(n) >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : Math.abs(n) >= 1e3 ? `$${(n / 1e3).toFixed(0)}k` : `$${n.toFixed(0)}`);

/** downstream buffers (not lags) between path position i and the DC: these need refilling after an outage */
function buffersBelow(f: Flow, i: number, idx: Index) {
  const d = dcIndex(f, idx); let b = 0;
  for (let k = i + 1; k < d; k++) b += idx.node.get(f.path[k])?.buffer ?? 0;
  return b;
}

export function simulate(twin: Twin, sc: Scenario, base: Index = buildIndex(twin)): SimResult {
  const H = Math.max(14, Math.round(sc.horizon));
  const P = twin.params;
  const chokes = sc.shocks.filter((s) => s.type === 'chokepoint' && s.days > 0);
  const cache = new Map<string, Index>([['', base]]);
  const idxFor = (ids: string[]) => {
    const k = [...new Set(ids)].sort().join(',');
    let v = cache.get(k);
    if (!v) { v = buildIndex(twin, k.split(',')); cache.set(k, v); }
    return v;
  };
  const closedAt = (t: number) => chokes.filter((s) => active(s, t)).map((s) => s.target);
  const notes: string[] = [];
  let freightExtra = 0, costImpact = 0;

  const flows: FlowSim[] = twin.flows.map((f) => {
    const p = base.product.get(f.sku)!;
    const dci = dcIndex(f, base);
    const keys = f.path.slice(0, dci).map((a, k) => `${a}>${f.path[k + 1]}`);
    const LT = leadTime(f, base);
    const arr = new Array(H + 1).fill(0);
    const causes = new Set<string>();
    let logistic = false, supply = false;

    // ---- batches travelling the (time-varying) lane network
    for (let t = Math.floor(-LT) - 2; t < H; t++) {
      let tau = t, extra = 0;
      for (const key of keys) {
        let lane = (chokes.length ? idxFor(closedAt(tau)) : base).lane.get(key);
        const b = base.lane.get(key)!;
        if (lane?.route && !lane.route.ok) {
          // no open route: the batch waits at the port until a chokepoint reopens
          let w = Math.ceil(tau);
          while (w < H + 365 && !idxFor(closedAt(w)).lane.get(key)?.route?.ok) w++;
          if (w >= H + 365) { tau = Infinity; break; }
          causes.add(`${b.from}→${b.to} blocked`); logistic = true;
          tau = w; lane = idxFor(closedAt(w)).lane.get(key);
        }
        if (!lane) continue;
        if (lane.transit > b.transit + 0.01 && b.transit > 0) {
          extra += lane.cost * (lane.transit / b.transit - 1);
          const why = closedAt(tau).map((c) => CHOKEPOINTS.find((x) => x.id === c)?.name ?? c).join(' + ');
          const city = (id: string) => base.node.get(id)?.city ?? id;
          causes.add(`${why} closed: ${city(b.from)}→${city(b.to)} +${(lane.transit - b.transit).toFixed(1)} d${lane.route?.via.includes('cape') && !b.route?.via.includes('cape') ? ' via the Cape' : ''}`);
          logistic = true;
        }
        tau += lane.transit;
      }
      if (t >= 0) freightExtra += extra * f.demand;
      if (!Number.isFinite(tau) || tau >= H + 1) continue;
      const i0 = Math.floor(tau), fr = tau - i0;
      if (i0 >= 0) arr[i0] += 1 - fr;
      if (i0 + 1 >= 0 && i0 + 1 <= H) arr[i0 + 1] += fr;
    }

    // ---- node outages
    const dcDown = new Array(H).fill(false);
    for (const s of sc.shocks.filter((x) => x.type === 'node' && x.days > 0)) {
      const i = f.path.indexOf(s.target);
      if (i < 0 || i > dci) continue;
      const n = base.node.get(s.target)!;
      if (i === dci) { for (let a = Math.max(0, s.start); a < Math.min(H, s.start + s.days); a++) dcDown[a] = true; causes.add(`${n.name} closed`); logistic = true; continue; }
      const { transit, absorb } = downstreamOf(f, i, base);
      const divert = n.kind === 'port' && (n.alternates?.length ?? 0) > 0;
      const short = divert ? 1 - P.divertShare : 1;
      const D = s.days;
      const g0 = s.start + transit + absorb, g1 = s.start + transit + D;
      for (let a = Math.max(0, Math.ceil(g0)); a < Math.min(H, g1); a++) arr[a] -= short;
      if (divert) {
        const inbound = i > 0 ? base.lane.get(`${f.path[i - 1]}>${f.path[i]}`) : undefined;
        freightExtra += P.divertShare * f.demand * overlap(s, H) * (inbound?.cost ?? 0.1);
        causes.add(`${n.name} down, ${Math.round(P.divertShare * 100)}% diverted to ${n.alternates!.map((x) => base.node.get(x)?.name ?? x).join(', ')}`);
      } else causes.add(D > absorb ? `${n.name} down ${D} d (buffers cover ${absorb.toFixed(0)} d)` : `${n.name} down ${D} d, absorbed by buffers`);
      if (n.kind === 'port') logistic = true; else supply = true;
      // recovery: refill buffers first, then catch up the DC at recoverySurge
      const surge = Math.max(0.05, P.recoverySurge);
      const bufDef = Math.min(D, buffersBelow(f, i, base)) * short;
      const dcDef = Math.max(0, D - absorb) * short;
      const r0 = s.start + D + bufDef / surge + transit;
      for (let a = Math.max(0, Math.ceil(r0)), left = dcDef; a < H && left > 1e-9; a++) { const x = Math.min(surge, left); arr[a] += x; left -= x; }
    }

    // ---- demand
    const dem = new Array(H).fill(f.demand);
    for (const s of sc.shocks.filter((x) => x.type === 'demand' && (x.target === '*' || x.target === f.sku))) {
      for (let a = Math.max(0, s.start); a < Math.min(H, s.start + s.days); a++) dem[a] *= 1 + s.pct / 100;
      causes.add(`demand ${s.pct > 0 ? '+' : ''}${s.pct}% for ${s.days} d`);
      if (s.pct > 0) { // planner reacts: extra supply arrives one lead time later, at recoverySurge
        const surge = Math.max(0.05, P.recoverySurge);
        for (let a = Math.max(0, Math.ceil(s.start + LT)), left = (s.pct / 100) * s.days; a < H && left > 1e-9; a++) { const x = Math.min(surge, left); arr[a] += x; left -= x; }
      }
    }

    // ---- inventory
    const stock: number[] = [], sold: number[] = [], arrivals: number[] = [];
    let st = f.onHand, backlog = 0, lost = 0, delayed = 0, shortU = 0, so: number | null = null, soDays = 0, minCover = Infinity, cum = f.onHand, minCum = f.onHand;
    let hit = false;
    for (let a = 0; a < H; a++) {
      const inbound = Math.max(0, arr[a]) * f.demand;
      if (Math.abs(arr[a] - 1) > 1e-3 || Math.abs(dem[a] - f.demand) > 1e-6 || dcDown[a]) hit = true;
      st += inbound; cum += inbound - dem[a]; minCum = Math.min(minCum, cum);
      const want = dem[a] + backlog;
      const s = dcDown[a] ? 0 : Math.min(st, want);
      st -= s;
      const servedNew = Math.min(s, dem[a]), shortNew = dem[a] - servedNew;
      backlog = backlog - (s - servedNew) + shortNew * P.backorder;
      lost += shortNew * (1 - P.backorder); delayed += shortNew * P.backorder; shortU += shortNew;
      if (shortNew > 1e-6) { soDays++; so ??= a; }
      minCover = Math.min(minCover, st / f.demand);
      stock.push(st); sold.push(s); arrivals.push(inbound);
    }
    return {
      id: f.id, sku: f.sku, product: p.name, dc: base.node.get(f.path[dci])?.name ?? '', color: p.color, base: f.demand,
      stock, demand: dem, sold, arrivals,
      lostUnits: lost, delayedUnits: delayed, shortUnits: shortU, backlogEnd: backlog,
      lostRevenue: lost * p.price, lostMargin: lost * (p.price - p.cost),
      firstStockout: so, stockoutDays: soDays, minCover, peakDeficit: Math.max(0, -minCum),
      hit, causes: [...causes], logistic, supply,
    };
  });

  // ---- cost shocks
  for (const s of sc.shocks.filter((x) => x.type === 'commodity' || x.type === 'fx')) {
    const days = overlap(s, H);
    let hitAmt = 0;
    for (const f of twin.flows) {
      const p = base.product.get(f.sku)!;
      const share = s.type === 'commodity'
        ? p.materials.filter((m) => m.name === s.target).reduce((a, m) => a + m.share, 0)
        : p.costShares.filter((c) => base.node.get(c.node)?.currency === s.target).reduce((a, c) => a + c.share, 0);
      hitAmt += p.cost * share * (s.pct / 100) * f.demand * days * (1 - P.passThrough);
    }
    costImpact += hitAmt;
    if (hitAmt === 0) notes.push(`${s.type === 'fx' ? s.target : s.target} has no exposure in this twin.`);
  }

  // ---- lanes
  const lanes: LaneImpact[] = [];
  const sets = [...new Set(chokes.map((s) => s.target))];
  if (sets.length) {
    const groups: string[][] = [];
    for (let t = 0; t < H; t++) { const c = closedAt(t); if (c.length && !groups.some((g) => g.join() === [...c].sort().join())) groups.push([...c].sort()); }
    for (const l of base.lanes.filter((x) => x.mode === 'ocean')) {
      let worst = l.transit, via = l.route?.via ?? [], blocked = false;
      for (const g of groups) {
        const r = idxFor(g).lane.get(`${l.from}>${l.to}`)!;
        if (r.route && !r.route.ok) blocked = true;
        else if (r.transit > worst) { worst = r.transit; via = r.route?.via ?? []; }
      }
      if (blocked || worst > l.transit + 0.01) lanes.push({ lane: l.id, from: l.from, to: l.to, base: l.transit, worst, via, blocked });
    }
    for (const id of sets) if (!lanes.some((l) => base.lanes.find((b) => b.id === l.lane)?.route?.via.includes(id))) {
      const cp = CHOKEPOINTS.find((c) => c.id === id);
      if (cp && !base.lanes.some((l) => l.route?.via.includes(id))) notes.push(`No ocean lane in this twin passes ${cp.name}.`);
    }
  }

  // ---- daily
  const daily = Array.from({ length: H }, (_, a) => {
    let lr = 0, d = 0, sv = 0;
    for (const f of flows) {
      const p = base.product.get(f.sku)!;
      const servedNew = Math.min(f.sold[a], f.demand[a]);
      lr += (f.demand[a] - servedNew) * (1 - P.backorder) * p.price;
      d += f.demand[a] * p.price; sv += servedNew * p.price;
    }
    return { lostRevenue: lr, fill: d ? sv / d : 1 };
  });

  const totals = {
    lostUnits: flows.reduce((a, f) => a + f.lostUnits, 0),
    delayedUnits: flows.reduce((a, f) => a + f.delayedUnits, 0),
    lostRevenue: flows.reduce((a, f) => a + f.lostRevenue, 0),
    lostMargin: flows.reduce((a, f) => a + f.lostMargin, 0),
    freightExtra, costImpact, total: 0,
  };
  totals.total = totals.lostMargin + freightExtra + costImpact;

  return { horizon: H, flows, daily, totals, lanes, notes, recs: recommend(twin, sc, base, flows, totals, H) };
}

function recommend(twin: Twin, sc: Scenario, idx: Index, flows: FlowSim[], totals: SimResult['totals'], H: number): Rec[] {
  const recs: Rec[] = [];
  const P = twin.params;
  const short = flows.filter((x) => x.shortUnits > 0.5);
  // air only helps when goods exist upstream (a logistics disruption, not a production outage)
  for (const f of short.filter((x) => x.logistic && !x.supply)) {
    const p = idx.product.get(f.sku)!;
    const units = f.shortUnits, cost = units * p.airCost;
    recs.push({ kind: 'air', title: `Air-bridge ${p.name} into ${f.dc}`, cost, saves: f.lostMargin,
      detail: `${Math.round(units).toLocaleString()} units at +$${p.airCost}/unit costs ${usd(cost)} vs ${usd(f.lostMargin)} margin lost. Book before day ${f.firstStockout ?? 0}.` });
  }
  if (short.length) {
    const earliest = Math.min(...sc.shocks.filter((s) => s.type !== 'commodity' && s.type !== 'fx').map((s) => s.start), H);
    let hold = 0, saves = 0, units = 0, maxLt = 0;
    const parts = short.map((f) => {
      const p = idx.product.get(f.sku)!;
      hold += f.peakDeficit * p.cost * HOLDING * (H / 365); saves += f.lostMargin; units += f.peakDeficit;
      maxLt = Math.max(maxLt, leadTime(twin.flows.find((x) => x.id === f.id)!, idx));
      return `${Math.round(f.peakDeficit).toLocaleString()} ${p.name} at ${f.dc}`;
    });
    recs.push({ kind: 'stock', title: `Pre-position ${Math.round(units).toLocaleString()} units of buffer stock`, cost: hold, saves, later: earliest < maxLt,
      detail: `${parts.join(' · ')}. Holding cost ~${usd(hold)} over ${H} d. Sea replenishment needs up to ${maxLt.toFixed(0)} d of warning${earliest < maxLt ? `; this shock starts on day ${earliest}, so it protects the next event, not this one` : ''}.` });
  }
  for (const s of sc.shocks.filter((x) => x.type === 'node')) {
    const n = idx.node.get(s.target);
    if (!n) continue;
    const affected = flows.filter((f) => twin.flows.find((x) => x.id === f.id)!.path.includes(n.id) && f.shortUnits > 0.5);
    if ((n.kind === 'supplier' || n.kind === 'factory') && affected.length) {
      const skus = [...new Set(affected.map((f) => f.sku))];
      const alts = twin.nodes.filter((a) => a.alternateFor?.some((k) => skus.includes(k)));
      if (alts.length && s.days > ALT_RAMP) {
        const best = [...alts].sort((a, b) => (a.costIndex ?? 1) - (b.costIndex ?? 1))[0];
        const frac = (s.days - ALT_RAMP) / s.days;
        const saves = affected.reduce((a, f) => a + f.lostMargin, 0) * frac;
        const prem = affected.reduce((a, f) => { const p = idx.product.get(f.sku)!; const sh = p.costShares.find((c) => c.node === n.id)?.share ?? 0.3; return a + ((best.costIndex ?? 1) - 1) * sh * p.cost * f.base * (s.days - ALT_RAMP); }, 0);
        recs.push({ kind: 'alt', title: `Switch ${skus.join(', ')} to ${best.name}`, cost: prem, saves,
          detail: `${best.name} (${best.country}) is pre-qualified at cost index ${(best.costIndex ?? 1).toFixed(2)}. After a ~${ALT_RAMP} d ramp it covers ${Math.round(frac * 100)}% of the outage window.` });
      } else if (!alts.length) recs.push({ kind: 'alt', title: `Qualify a second source for ${n.name}`, detail: `No alternate in the twin can make ${skus.join(', ')}. Single-source exposure: ${s.days} d outage vs ${n.ttr} d TTR.` });
    }
    if (n.kind === 'port' && !n.alternates?.length && affected.length) recs.push({ kind: 'divert', title: `Pre-book alternate port capacity for ${n.name}`, detail: 'No alternate port in the twin, so nothing can be diverted. Add one in the Twin editor to test.' });
  }
  for (const s of sc.shocks.filter((x) => x.type === 'demand' && x.pct > 0)) {
    const hit = flows.filter((f) => (s.target === '*' || f.sku === s.target) && f.shortUnits > 0.5);
    if (hit.length) recs.push({ kind: 'expedite', title: `Expedite ${s.target === '*' ? 'all SKUs' : s.target} ahead of the +${s.pct}% surge`, detail: `Plan-rate replenishment reacts only after one lead time; book capacity now to raise supply by ${s.pct}% from day ${s.start}.` });
  }
  if (totals.costImpact > 0) {
    const absorbed = totals.costImpact, gross = absorbed / Math.max(1e-6, 1 - P.passThrough);
    recs.push({ kind: 'hedge', title: 'Hedge or pass through the cost shock', saves: gross * 0.25,
      detail: `${usd(absorbed)} lands on margin at ${Math.round(P.passThrough * 100)}% pass-through. Each +10 pts of pass-through recovers ${usd(gross * 0.1)}; a 70% hedge would cap it near ${usd(absorbed * 0.3)}.` });
  }
  if (!recs.length) recs.push({ kind: 'ok', title: 'Absorbed', detail: 'Buffers, stock and diversion cover this scenario without lost sales.' });
  const net = (r: Rec) => (r.later ? -1e15 : 0) + (r.saves ?? 0) - (r.cost ?? 0);
  return recs.sort((a, b) => net(b) - net(a));
}

// ---------------------------------------------------------------- scenario store
const SKEY = 'supplytwin.scenarios.v1';
export const loadScenarios = (): Scenario[] => { try { return JSON.parse(localStorage.getItem(SKEY) ?? '[]'); } catch { return []; } };
export const saveScenarios = (s: Scenario[]) => { try { localStorage.setItem(SKEY, JSON.stringify(s)); } catch { /* quota */ } };
export const uid = () => Math.random().toString(36).slice(2, 9);
export const shockLabel = (s: Shock, nodes: TwinNode[]) => {
  switch (s.type) {
    case 'chokepoint': return `${CHOKEPOINTS.find((c) => c.id === s.target)?.name ?? s.target} closed`;
    case 'node': return `${nodes.find((n) => n.id === s.target)?.name ?? s.target} outage`;
    case 'demand': return `Demand ${s.target === '*' ? 'all SKUs' : s.target} ${s.pct > 0 ? '+' : ''}${s.pct}%`;
    case 'commodity': return `${s.target[0].toUpperCase()}${s.target.slice(1)} ${s.pct > 0 ? '+' : ''}${s.pct}%`;
    case 'fx': return `${s.target} ${s.pct > 0 ? '+' : ''}${s.pct}% vs USD`;
  }
};
export { usd };
