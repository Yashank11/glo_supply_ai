// Time-to-Survive vs Time-to-Recover (Simchi-Levi, Schmidt & Wei, HBR 2014).
// TTS: how long demand can still be met after a node goes down (pipeline + buffers + DC stock).
// TTR: how long the node takes to come back. Where TTR > TTS, revenue is lost.
import type { Twin } from './types';
import { type Index, dcIndex, downstreamOf } from './twin';

export interface NodeResilience {
  id: string;
  name: string;
  kind: string;
  flows: number;
  revenuePerDay: number;
  tts: number;
  ttr: number;
  gap: number;
  lostRevenue: number;
  divert?: string;
  limiting?: string;
}

export function resilience(twin: Twin, idx: Index): NodeResilience[] {
  const out = new Map<string, NodeResilience>();
  const { backorder, divertShare } = twin.params;
  for (const f of twin.flows) {
    const p = idx.product.get(f.sku); if (!p) continue;
    const dci = dcIndex(f, idx);
    f.path.forEach((nid, i) => {
      if (i > dci) return; // customers: no supply role
      const n = idx.node.get(nid); if (!n) return;
      const { transit, absorb } = downstreamOf(f, i, idx);
      const cover = f.demand > 0 ? f.onHand / f.demand : Infinity;
      // the DC itself: stock is inaccessible while it is down
      let tts = i === dci ? 0 : transit + absorb + cover;
      let divert: string | undefined;
      if (n.kind === 'port' && n.alternates?.length) {
        // diversion keeps divertShare of volume moving; only the remainder draws on stock
        const short = Math.max(1e-6, 1 - divertShare);
        tts = transit + absorb + cover / short;
        divert = n.alternates.map((a) => idx.node.get(a)?.name ?? a).join(', ');
      }
      const lostDays = Math.max(0, n.ttr - tts);
      const shortRate = n.kind === 'port' && divert ? 1 - divertShare : 1;
      const lost = lostDays * f.demand * shortRate * p.price * (1 - backorder);
      const r = out.get(nid) ?? { id: nid, name: n.name, kind: n.kind, flows: 0, revenuePerDay: 0, tts: Infinity, ttr: n.ttr, gap: 0, lostRevenue: 0, divert };
      r.flows += 1;
      r.revenuePerDay += f.demand * p.price;
      if (tts < r.tts) { r.tts = tts; r.limiting = `${p.name} → ${idx.node.get(f.path[dci])?.name ?? ''}`; }
      r.lostRevenue += lost;
      r.gap = r.ttr - r.tts;
      out.set(nid, r);
    });
  }
  return [...out.values()].sort((a, b) => b.lostRevenue - a.lostRevenue || a.gap - b.gap);
}
