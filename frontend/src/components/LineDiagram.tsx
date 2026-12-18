import { useMemo } from 'react';
import type { Twin } from '../lib/types';
import type { Index } from '../lib/twin';
import type { RiskParts } from '../lib/risk';
import type { NodeResilience } from '../lib/resilience';
import { colorOf } from '../lib/format';

// Metro-map schematic: columns are tiers counted back from the customer, so every
// origin port lines up, every DC lines up, and so on. Each flow is one coloured line.
const COLW = 150, ROWH = 54, PADX = 70, PADY = 46;

export default function LineDiagram({ twin, idx, selected, onSelect, risk, res, highlight }: {
  twin: Twin; idx: Index; selected: string | null; onSelect: (id: string | null) => void;
  risk: Map<string, RiskParts>; res: NodeResilience[]; highlight: Set<string> | null;
}) {
  const layout = useMemo(() => {
    const used = new Set(twin.flows.flatMap((f) => f.path));
    const rev = new Map<string, number>();
    for (const f of twin.flows) f.path.forEach((n, i) => rev.set(n, Math.max(rev.get(n) ?? 0, f.path.length - 1 - i)));
    const maxD = Math.max(0, ...rev.values());
    const cols = new Map<number, string[]>();
    // order by first appearance across flows, which keeps each product's line straight
    for (const f of twin.flows) for (const n of f.path) {
      const c = maxD - (rev.get(n) ?? 0);
      const arr = cols.get(c) ?? []; if (!arr.includes(n)) arr.push(n); cols.set(c, arr);
    }
    const alts = twin.nodes.filter((n) => !used.has(n.id) && n.alternateFor);
    const pos = new Map<string, [number, number]>();
    const rows = Math.max(...[...cols.values()].map((a) => a.length), 1);
    for (const [c, ids] of cols) ids.forEach((id, r) => pos.set(id, [PADX + c * COLW, PADY + (r + (rows - ids.length) / 2) * ROWH]));
    alts.forEach((n, i) => pos.set(n.id, [PADX + i * COLW * 0.9, PADY + rows * ROWH + 34]));
    return { pos, width: PADX * 2 + maxD * COLW, height: PADY + rows * ROWH + (alts.length ? 70 : 10), alts, maxD };
  }, [twin]);

  // offset parallel lines sharing a segment
  const segs = useMemo(() => {
    const share = new Map<string, string[]>();
    for (const f of twin.flows) for (let i = 0; i < f.path.length - 1; i++) {
      const k = `${f.path[i]}>${f.path[i + 1]}`; const a = share.get(k) ?? []; a.push(f.id); share.set(k, a);
    }
    return share;
  }, [twin.flows]);

  const tier = ['Tier 2', 'Tier 1', 'Assembly', 'Origin port', 'Dest. port', 'DC', 'Customer'];
  const resMap = new Map(res.map((r) => [r.id, r]));
  const op = (id: string) => (highlight && !highlight.has(id) ? 0.18 : 1);

  return (
    <div className="w-full h-full overflow-auto bg-ink">
      <svg viewBox={`0 0 ${layout.width} ${layout.height}`} width="100%" height="100%" style={{ minWidth: 620, maxHeight: layout.height * 1.15 }} preserveAspectRatio="xMidYMin meet" className="block mx-auto" onClick={(e) => { if (e.target === e.currentTarget) onSelect(null); }}>
        {Array.from({ length: layout.maxD + 1 }, (_, c) => (
          <text key={c} x={PADX + c * COLW} y={18} textAnchor="middle" className="label" fill="var(--color-mute)" fontSize={9.5} fontFamily="var(--font-mono)" letterSpacing=".12em">
            {(tier[tier.length - 1 - (layout.maxD - c)] ?? `T${c}`).toUpperCase()}
          </text>
        ))}
        {twin.flows.map((f) => {
          const color = idx.product.get(f.sku)?.color ?? '#fff';
          const pts = f.path.map((id, i) => {
            const [x, y] = layout.pos.get(id)!;
            const k = i < f.path.length - 1 ? `${id}>${f.path[i + 1]}` : `${f.path[i - 1]}>${id}`;
            const g = segs.get(k) ?? [f.id];
            const o = (g.indexOf(f.id) - (g.length - 1) / 2) * 5;
            return [x, y + o] as [number, number];
          });
          let d = `M${pts[0][0]},${pts[0][1]}`;
          for (let i = 1; i < pts.length; i++) {
            const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
            if (Math.abs(y1 - y0) < 1) { d += `L${x1},${y1}`; continue; }
            const dx = Math.min(Math.abs(y1 - y0), COLW * 0.6) / 2; const mx = (x0 + x1) / 2;
            d += `L${mx - dx},${y0}L${mx + dx},${y1}L${x1},${y1}`;
          }
          const dimmed = !!highlight && !!selected && !f.path.includes(selected);
          return <path key={f.id} d={d} fill="none" stroke={color} strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" opacity={dimmed ? 0.15 : 0.95} />;
        })}
        {layout.alts.length > 0 && (
          <text x={PADX - 40} y={PADY + (layout.height - PADY - 70) + 10} fill="var(--color-mute)" fontSize={9.5} fontFamily="var(--font-mono)" letterSpacing=".12em">QUALIFIED ALTERNATES</text>
        )}
        {[...layout.pos.entries()].map(([id, [x, y]]) => {
          const n = idx.node.get(id)!;
          const r = resMap.get(id);
          const gap = r && r.ttr > r.tts && n.kind !== 'warehouse';
          const rk = risk.get(id)?.total ?? 0;
          const sel = selected === id;
          return (
            <g key={id} transform={`translate(${x},${y})`} opacity={op(id)} className="cursor-pointer" onClick={(e) => { e.stopPropagation(); onSelect(sel ? null : id); }}>
              {sel && <circle r={15} fill="none" stroke="var(--color-sign)" strokeWidth={2} />}
              <circle r={9} fill="var(--color-chalk)" stroke={n.alternateFor ? 'var(--color-mute)' : 'var(--color-ink)'} strokeWidth={3} strokeDasharray={n.alternateFor ? '3 2' : undefined} />
              <circle r={3.4} fill={n.kind === 'customer' ? 'var(--color-ink)' : colorOf(rk)} />
              <text y={-15} textAnchor="middle" fontSize={11} fontWeight={800} fill="var(--color-chalk)" style={{ textTransform: 'uppercase' }}>{n.name.length > 20 ? `${n.name.slice(0, 19)}…` : n.name}</text>
              <text y={24} textAnchor="middle" fontSize={9.5} fill="var(--color-mute)" fontFamily="var(--font-mono)">{n.city}</text>
              {gap && <g transform="translate(11,-4)"><rect width={34} height={13} fill="var(--color-stop)" /><text x={17} y={9.5} textAnchor="middle" fontSize={8.5} fontWeight={800} fill="var(--color-ink)" fontFamily="var(--font-mono)">GAP</text></g>}
              <title>{`${n.name}${r ? ` · survives ${Number.isFinite(r.tts) ? r.tts.toFixed(0) : '∞'} d, recovers in ${r.ttr} d` : ''}`}</title>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
