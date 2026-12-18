import type { Twin, TwinNode, Lane, Flow, Product } from './types';
import { seaRoute, CHOKEPOINTS, haversineKm, type SeaRoute } from './geo';

export interface ResolvedLane extends Lane {
  transit: number;
  route?: SeaRoute;
  km: number;
}

export interface Index {
  node: Map<string, TwinNode>;
  product: Map<string, Product>;
  lane: Map<string, ResolvedLane>; // key `${from}>${to}`
  lanes: ResolvedLane[];
}

export const closedSet = (chokepointIds: string[]) =>
  new Set(CHOKEPOINTS.filter((c) => chokepointIds.includes(c.id)).flatMap((c) => c.closes));

/** Resolve every lane's transit time; ocean lanes are routed over the sea-lane network. */
export function resolveLanes(twin: Twin, closedChokepoints: string[] = []): ResolvedLane[] {
  const node = new Map(twin.nodes.map((n) => [n.id, n]));
  const closed = closedSet(closedChokepoints);
  return twin.lanes.map((l) => {
    const a = node.get(l.from), b = node.get(l.to);
    if (l.mode === 'ocean' && a?.sea && b?.sea) {
      const route = seaRoute(a.sea, b.sea, closed, twin.params.speedKn);
      return { ...l, transit: route.days, route, km: route.km };
    }
    const km = a && b ? haversineKm([a.lat, a.lon], [b.lat, b.lon]) : 0;
    return { ...l, transit: l.days ?? 1, km };
  });
}

export function buildIndex(twin: Twin, closedChokepoints: string[] = []): Index {
  const lanes = resolveLanes(twin, closedChokepoints);
  return {
    node: new Map(twin.nodes.map((n) => [n.id, n])),
    product: new Map(twin.products.map((p) => [p.sku, p])),
    lane: new Map(lanes.map((l) => [`${l.from}>${l.to}`, l])),
    lanes,
  };
}

export const dcIndex = (flow: Flow, idx: Index) => {
  for (let i = flow.path.length - 1; i >= 0; i--) if (idx.node.get(flow.path[i])?.kind === 'warehouse') return i;
  return flow.path.length - 1;
};

/** Lanes along a flow path, in order. */
export const flowLanes = (flow: Flow, idx: Index) =>
  flow.path.slice(0, -1).map((a, i) => idx.lane.get(`${a}>${flow.path[i + 1]}`)).filter(Boolean) as ResolvedLane[];

/** Days from leaving node at path position i until arriving at the DC, and the buffers/lags that absorb an outage at i. */
export function downstreamOf(flow: Flow, i: number, idx: Index) {
  const d = dcIndex(flow, idx);
  let transit = 0, absorb = 0;
  for (let k = i; k < d; k++) {
    const lane = idx.lane.get(`${flow.path[k]}>${flow.path[k + 1]}`);
    transit += lane?.transit ?? 0;
    absorb += lane?.lag ?? 0;
    if (k + 1 < d) absorb += idx.node.get(flow.path[k + 1])?.buffer ?? 0;
  }
  return { transit, absorb };
}

/** The node and everything downstream of it on any flow (its blast radius). */
export function downstream(twin: Twin, id: string) {
  const set = new Set<string>([id]);
  for (const f of twin.flows) { const i = f.path.indexOf(id); if (i >= 0) f.path.slice(i).forEach((x) => set.add(x)); }
  return set;
}

export const leadTime = (flow: Flow, idx: Index) => downstreamOf(flow, 0, idx).transit;
export const daysOfCover = (f: Flow) => (f.demand > 0 ? f.onHand / f.demand : Infinity);
export const revenuePerDay = (f: Flow, idx: Index) => f.demand * (idx.product.get(f.sku)?.price ?? 0);

// ---------------------------------------------------------------- persistence
const KEY = 'supplytwin.twin.v1';
export function loadTwin(fallback: Twin): Twin {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) { const t = JSON.parse(raw) as Twin; if (t.nodes?.length && t.flows) return { ...fallback, ...t, params: { ...fallback.params, ...t.params } }; }
  } catch { /* corrupted: use the template */ }
  return structuredClone(fallback);
}
export const saveTwin = (t: Twin) => { try { localStorage.setItem(KEY, JSON.stringify(t)); } catch { /* quota */ } };

/** Basic validation for imported JSON. Returns an error message or null. */
export function validateTwin(t: unknown): string | null {
  const x = t as Twin;
  if (!x || !Array.isArray(x.nodes) || !Array.isArray(x.lanes) || !Array.isArray(x.products) || !Array.isArray(x.flows)) return 'Expected { nodes, lanes, products, flows } arrays.';
  const ids = new Set(x.nodes.map((n) => n.id));
  for (const n of x.nodes) if (!n.id || !n.kind || !Number.isFinite(n.lat) || !Number.isFinite(n.lon)) return `Node ${n.id ?? '?'} needs id, kind, lat and lon.`;
  for (const l of x.lanes) if (!ids.has(l.from) || !ids.has(l.to)) return `Lane ${l.id} references an unknown node.`;
  const skus = new Set(x.products.map((p) => p.sku));
  for (const f of x.flows) {
    if (!skus.has(f.sku)) return `Flow ${f.id} uses unknown SKU ${f.sku}.`;
    for (const n of f.path) if (!ids.has(n)) return `Flow ${f.id} passes unknown node ${n}.`;
    for (let i = 0; i < f.path.length - 1; i++) if (!x.lanes.some((l) => l.from === f.path[i] && l.to === f.path[i + 1])) return `Flow ${f.id}: no lane ${f.path[i]} → ${f.path[i + 1]}.`;
  }
  return null;
}
