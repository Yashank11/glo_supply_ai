import type { Twin } from './types';
import type { Index } from './twin';
import type { Exposure, NodeWx } from './signals';
import { code } from './format';

// Departures-board rows: one per lane in use, with a status from routing, weather and hazards.
const SHORT: Record<string, string> = { red_sea: 'Red Sea', suez: 'Suez', panama: 'Panama', malacca: 'Malacca', hormuz: 'Hormuz', taiwan: 'Taiwan Str', gibraltar: 'Gibraltar', cape: 'Cape' };

export type LaneStatus = 'ON TIME' | 'WATCH' | 'WEATHER' | 'REROUTED' | 'BLOCKED';
export interface BoardRow { id: string; from: string; to: string; mode: 'ocean' | 'air' | 'road' | 'rail'; colors: string[]; via: string; transit: number; delta: number; status: LaneStatus; why: string }

export function boardRows(twin: Twin, idx: Index, base: Index, exposures: Exposure[], wx: NodeWx[]): BoardRow[] {
  const exp = new Map<string, number>();
  for (const e of exposures) exp.set(e.node.id, Math.max(exp.get(e.node.id) ?? 0, e.score));
  const w = new Map(wx.map((x) => [x.id, x]));
  const used = new Map<string, string[]>();
  for (const f of twin.flows) for (let i = 0; i < f.path.length - 1; i++) {
    const k = `${f.path[i]}>${f.path[i + 1]}`; const c = idx.product.get(f.sku)?.color ?? '#fff';
    const a = used.get(k) ?? []; if (!a.includes(c)) a.push(c); used.set(k, a);
  }
  return idx.lanes.filter((l) => used.has(`${l.from}>${l.to}`) && idx.node.get(l.to)?.kind !== 'customer').map((l) => {
    const a = idx.node.get(l.from)!, b = idx.node.get(l.to)!;
    const bl = base.lane.get(`${l.from}>${l.to}`)!;
    const delta = l.transit - bl.transit;
    const wxS = Math.max(w.get(l.from)?.score ?? 0, w.get(l.to)?.score ?? 0);
    const hz = Math.max(exp.get(l.from) ?? 0, exp.get(l.to) ?? 0);
    let status: LaneStatus = 'ON TIME', why = '';
    if (l.route && !l.route.ok) { status = 'BLOCKED'; why = 'No open sea route'; }
    else if (delta > 0.05) { status = 'REROUTED'; why = `+${delta.toFixed(1)} d`; }
    else if (wxS >= 60) { status = 'WEATHER'; const ww = [w.get(l.from), w.get(l.to)].flatMap((x) => x?.days.slice(0, 3) ?? []).sort((p, q) => q.score - p.score)[0]; why = ww?.why[0] ?? ''; }
    else if (hz >= 35 || wxS >= 35) { status = 'WATCH'; why = hz >= 35 ? exposures.find((e) => e.node.id === l.from || e.node.id === l.to)?.hazard.title ?? '' : [w.get(l.from), w.get(l.to)].flatMap((x) => x?.days.slice(0, 3) ?? []).sort((p, q) => q.score - p.score)[0]?.why[0] ?? ''; }
    const via = l.mode === 'ocean' ? (l.route?.via ?? []).map((v) => SHORT[v] ?? v).join(' · ') || 'DIRECT' : l.mode.toUpperCase();
    return { id: l.id, from: `${code(a.city)} ${a.name}`, to: `${code(b.city)} ${b.city}`, mode: l.mode, colors: used.get(`${l.from}>${l.to}`)!, via, transit: l.transit, delta, status, why };
  }).sort((p, q) => ['BLOCKED', 'REROUTED', 'WEATHER', 'WATCH', 'ON TIME'].indexOf(p.status) - ['BLOCKED', 'REROUTED', 'WEATHER', 'WATCH', 'ON TIME'].indexOf(q.status) || q.transit - p.transit);
}

