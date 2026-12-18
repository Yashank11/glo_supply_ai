import { useEffect, useMemo, useRef, useState } from 'react';
import { geoEqualEarth, geoPath, geoGraticule10, geoCircle } from 'd3-geo';
import { zoom, zoomIdentity, type ZoomBehavior, type ZoomTransform } from 'd3-zoom';
import { select } from 'd3-selection';
import 'd3-transition';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { Feature, FeatureCollection, Geometry, LineString } from 'geojson';
import world from 'world-atlas/countries-110m.json';
import { Plus, Minus, LocateFixed } from 'lucide-react';
import type { Twin, TwinNode } from '../lib/types';
import type { Index, ResolvedLane } from '../lib/twin';
import { flowLanes } from '../lib/twin';
import { CHOKEPOINTS, WAYPOINTS } from '../lib/geo';
import type { Hazard, Exposure } from '../lib/signals';
import { hazardReach } from '../lib/signals';
import type { RiskParts, Indicators } from '../lib/risk';
import { geoScore } from '../lib/risk';
import { colorOf, KIND_LABEL } from '../lib/format';

const W = 1000, H = 500;
const topo = world as unknown as Topology<{ countries: GeometryCollection<{ name: string }> }>;
const countries = feature(topo, topo.objects.countries) as FeatureCollection<Geometry, { name: string }>;
const projection = geoEqualEarth().rotate([-150, 0]).fitExtent([[6, 6], [W - 6, H - 6]], { type: 'Sphere' });
const path = geoPath(projection);
const grat = path(geoGraticule10()) ?? '';
const sphere = path({ type: 'Sphere' }) ?? '';

function laneGeometry(l: ResolvedLane, idx: Index): LineString {
  const a = idx.node.get(l.from)!, b = idx.node.get(l.to)!;
  const coords: [number, number][] = [[a.lon, a.lat]];
  if (l.mode === 'ocean' && l.route?.ok) for (const w of l.route.wps) coords.push([WAYPOINTS[w].at[1], WAYPOINTS[w].at[0]]);
  coords.push([b.lon, b.lat]);
  return { type: 'LineString', coordinates: coords };
}

interface Props {
  twin: Twin; idx: Index; baseIdx: Index;
  selected: string | null; onSelect: (id: string | null) => void;
  closed: string[]; onToggleChoke: (id: string) => void;
  hazards: Hazard[]; exposures: Exposure[]; risk: Map<string, RiskParts>; ind: Indicators | null;
  highlight?: Set<string> | null; riskLayer: boolean; hazardLayer: boolean;
}

function Glyph({ n, r, stroke, fill }: { n: TwinNode; r: number; stroke: string; fill: string }) {
  const sw = r * 0.38;
  switch (n.kind) {
    case 'supplier': return <rect x={-r} y={-r} width={r * 2} height={r * 2} fill={fill} stroke={stroke} strokeWidth={sw} />;
    case 'factory': return <polygon points={[0, 1, 2, 3, 4, 5].map((i) => `${r * 1.15 * Math.cos((Math.PI / 3) * i)},${r * 1.15 * Math.sin((Math.PI / 3) * i)}`).join(' ')} fill={fill} stroke={stroke} strokeWidth={sw} />;
    case 'port': return <circle r={r * 1.05} fill={fill} stroke={stroke} strokeWidth={sw} />;
    case 'warehouse': return <polygon points={`0,${-r * 1.2} ${r * 1.1},${r * 0.8} ${-r * 1.1},${r * 0.8}`} fill={fill} stroke={stroke} strokeWidth={sw} />;
    default: return <circle r={r * 0.6} fill={stroke} />;
  }
}

export default function WorldMap(p: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const zRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const [t, setT] = useState<ZoomTransform>(zoomIdentity);
  const [hover, setHover] = useState<string | null>(null);
  const k = t.k;

  useEffect(() => {
    const svg = svgRef.current!;
    const z = zoom<SVGSVGElement, unknown>().scaleExtent([1, 9]).translateExtent([[0, 0], [W, H]]).on('zoom', (e) => setT(e.transform));
    zRef.current = z;
    select(svg).call(z).on('dblclick.zoom', null);
    return () => { select(svg).on('.zoom', null); };
  }, []);
  const zoomBy = (f: number) => { const s = select(svgRef.current!); zRef.current?.scaleBy(s.transition().duration(250) as never, f); };
  const reset = () => { const s = select(svgRef.current!); zRef.current?.transform(s.transition().duration(300) as never, zoomIdentity); };

  const countryLayer = useMemo(() => countries.features.map((f: Feature<Geometry, { name: string }>, i) => {
    const iso = p.ind?.atlas[String(f.id)];
    const g = p.riskLayer && iso && p.ind ? geoScore(iso, p.ind, p.twin) : null;
    const fill = g === null ? 'var(--color-ink-3)' : `rgba(255,77,67,${Math.max(0.04, Math.min(0.62, ((g - 20) / 70) * 0.62)).toFixed(3)})`;
    return <path key={i} d={path(f) ?? ''} fill={fill} stroke="var(--color-line-2)" strokeWidth={0.5} vectorEffect="non-scaling-stroke"><title>{`${f.properties.name}${g !== null ? ` · geo risk ${g.toFixed(0)}` : ''}`}</title></path>;
  }), [p.riskLayer, p.ind, p.twin]);

  // lanes used by flows, with the products they carry
  const laneFlows = useMemo(() => {
    const m = new Map<string, { lane: ResolvedLane; colors: string[]; d: string; base?: string }>();
    for (const f of p.twin.flows) {
      const color = p.idx.product.get(f.sku)?.color ?? '#fff';
      for (const l of flowLanes(f, p.idx)) {
        const key = `${l.from}>${l.to}`;
        let e = m.get(key);
        if (!e) {
          const b = p.baseIdx.lane.get(key);
          const rerouted = b && l.mode === 'ocean' && Math.abs(b.transit - l.transit) > 0.01;
          e = { lane: l, colors: [], d: path(laneGeometry(l, p.idx)) ?? '', base: rerouted && b ? path(laneGeometry(b, p.baseIdx)) ?? '' : undefined };
          m.set(key, e);
        }
        if (!e.colors.includes(color)) e.colors.push(color);
      }
    }
    return [...m.values()];
  }, [p.twin, p.idx, p.baseIdx]);

  const reach = useMemo(() => {
    const seen = new Set<string>();
    return p.exposures.filter((e) => (seen.has(e.hazard.id) ? false : (seen.add(e.hazard.id), true))).map((e) => ({
      h: e.hazard, d: path(geoCircle().center([e.hazard.lon, e.hazard.lat]).radius(hazardReach(e.hazard).km / 111.2)()) ?? '',
    }));
  }, [p.exposures]);

  const nodeXY = useMemo(() => new Map(p.twin.nodes.map((n) => [n.id, projection([n.lon, n.lat]) ?? [0, 0]])), [p.twin.nodes]);
  const dim = (id: string) => (p.highlight && !p.highlight.has(id) ? 0.22 : 1);
  const labelFor = new Set([p.selected, hover].filter(Boolean) as string[]);
  const hv = hover ? p.idx.node.get(hover) : null;

  return (
    <div className="absolute inset-0 bg-ink select-none">
      <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className="w-full h-full cursor-grab active:cursor-grabbing" preserveAspectRatio="xMidYMid meet" onClick={(e) => { if (e.target === e.currentTarget) p.onSelect(null); }}>
        <g transform={t.toString()}>
          <path d={sphere} fill="#121316" onClick={() => p.onSelect(null)} />
          <path d={grat} fill="none" stroke="#1d1f23" strokeWidth={0.6} vectorEffect="non-scaling-stroke" pointerEvents="none" />
          <g onClick={() => p.onSelect(null)}>{countryLayer}</g>

          {p.hazardLayer && reach.map(({ h, d }) => (
            <path key={`r-${h.id}`} d={d} fill={h.level === 'red' ? 'rgba(255,77,67,.13)' : 'rgba(255,212,0,.10)'} stroke={h.level === 'red' ? 'var(--color-stop)' : 'var(--color-sign)'} strokeDasharray="3 3" strokeWidth={0.8} vectorEffect="non-scaling-stroke" pointerEvents="none" />
          ))}

          {laneFlows.map(({ lane, base }) => base && (
            <path key={`g-${lane.id}`} d={base} fill="none" stroke="var(--color-mute)" strokeWidth={1} strokeDasharray="1 4" vectorEffect="non-scaling-stroke" opacity={0.8} pointerEvents="none" />
          ))}
          {laneFlows.map(({ lane, d, colors, base }) => {
            const op = Math.min(dim(lane.from), dim(lane.to));
            return (
              <g key={lane.id} opacity={op} pointerEvents="none">
                <path d={d} fill="none" stroke={base ? 'var(--color-sign)' : '#3a3d44'} strokeWidth={base ? 1.6 : 1.3} strokeDasharray={lane.mode === 'air' ? '4 3' : undefined} vectorEffect="non-scaling-stroke" opacity={base ? 0.55 : 1} />
                {colors.map((c, i) => (
                  <path key={c} d={d} fill="none" stroke={c} strokeWidth={2.4} strokeLinecap="round" className="flowline" vectorEffect="non-scaling-stroke"
                    style={{ strokeDasharray: '2 8', animationDelay: `${-(i / colors.length) * 0.4}s`, animationDuration: lane.mode === 'air' ? '0.8s' : '1.6s' }} />
                ))}
              </g>
            );
          })}

          {p.hazardLayer && p.hazards.map((h) => {
            const xy = projection([h.lon, h.lat]); if (!xy) return null;
            const r = (h.type === 'EQ' ? 1.2 + Math.max(0, (h.mag ?? 4.5) - 4.5) * 1.3 : 3) / Math.sqrt(k);
            return (
              <g key={h.id} transform={`translate(${xy[0]},${xy[1]})`}>
                <circle r={r} fill={h.level === 'red' ? 'var(--color-stop)' : h.level === 'orange' ? 'var(--color-sign)' : '#8a8d94'} opacity={0.85} />
                {h.level !== 'green' && <circle r={r} fill="none" stroke={h.level === 'red' ? 'var(--color-stop)' : 'var(--color-sign)'} strokeWidth={0.8 / k} className="animate-pulse-ring" pointerEvents="none" />}
                <title>{`${h.source} · ${h.title}${h.severity ? ` · ${h.severity}` : ''}`}</title>
              </g>
            );
          })}

          {CHOKEPOINTS.map((c) => {
            const xy = projection([c.at[1], c.at[0]]); if (!xy) return null;
            const shut = p.closed.includes(c.id); const s = 5.5 / k;
            return (
              <g key={c.id} transform={`translate(${xy[0]},${xy[1]})`} className="cursor-pointer" onClick={(e) => { e.stopPropagation(); p.onToggleChoke(c.id); }}>
                <rect x={-s} y={-s} width={s * 2} height={s * 2} transform="rotate(45)" fill={shut ? 'var(--color-stop)' : 'var(--color-ink)'} stroke={shut ? 'var(--color-stop)' : 'var(--color-sign)'} strokeWidth={1.4 / k} />
                {shut && <path d={`M${-s * 0.6},${-s * 0.6}L${s * 0.6},${s * 0.6}M${s * 0.6},${-s * 0.6}L${-s * 0.6},${s * 0.6}`} stroke="var(--color-ink)" strokeWidth={1.6 / k} />}
                <title>{`${c.name}: click to ${shut ? 'reopen' : 'close'}. ${c.note}`}</title>
              </g>
            );
          })}

          {p.twin.nodes.map((n) => {
            const [x, y] = nodeXY.get(n.id)!;
            const r = (n.kind === 'customer' ? 4 : 4.6) / Math.sqrt(k) / (k > 3 ? 1.25 : 1);
            const rk = p.risk.get(n.id)?.total ?? 0;
            const sel = p.selected === n.id;
            const alt = !!n.alternateFor;
            return (
              <g key={n.id} transform={`translate(${x},${y})`} className="cursor-pointer" opacity={dim(n.id) * (alt ? 0.75 : 1)}
                onClick={(e) => { e.stopPropagation(); p.onSelect(sel ? null : n.id); }} onMouseEnter={() => setHover(n.id)} onMouseLeave={() => setHover(null)}>
                {sel && <circle r={r * 2.6} fill="none" stroke="var(--color-sign)" strokeWidth={1.2 / k} />}
                <Glyph n={n} r={r} stroke={n.kind === 'customer' ? 'var(--color-chalk-dim)' : colorOf(rk)} fill={alt ? 'var(--color-ink-3)' : 'var(--color-ink)'} />
                {alt && <circle r={r * 0.35} fill="var(--color-chalk-dim)" />}
              </g>
            );
          })}

          {[...labelFor].map((id) => {
            const n = p.idx.node.get(id); if (!n) return null;
            const [x, y] = nodeXY.get(id)!;
            const fs = 11 / k;
            return (
              <g key={`l-${id}`} transform={`translate(${x + 8 / k},${y - 8 / k})`} pointerEvents="none">
                <rect x={-2 / k} y={-fs - 2 / k} width={(n.name.length * 0.62 + 1) * fs} height={fs + 5 / k} fill="var(--color-sign)" />
                <text fontSize={fs} fontWeight={800} fill="var(--color-ink)" style={{ textTransform: 'uppercase', letterSpacing: '.03em' }}>{n.name}</text>
              </g>
            );
          })}
        </g>
      </svg>

      {hv && (
        <div className="absolute left-3 bottom-3 panel px-2.5 py-1.5 text-[11px] pointer-events-none max-w-[70%]">
          <span className="label mr-2">{KIND_LABEL[hv.kind]}</span>{hv.name} · {hv.city}, {hv.country}
          {p.risk.get(hv.id) && <span className="num ml-2" style={{ color: colorOf(p.risk.get(hv.id)!.total) }}>risk {p.risk.get(hv.id)!.total.toFixed(0)}</span>}
          {hv.alternateFor && <span className="ml-2 text-chalk-dim">· qualified alternate</span>}
        </div>
      )}
      <div className="absolute right-2 top-2 flex flex-col gap-1 no-print">
        <button className="btn !p-1.5" onClick={() => zoomBy(1.6)} aria-label="Zoom in"><Plus size={13} /></button>
        <button className="btn !p-1.5" onClick={() => zoomBy(1 / 1.6)} aria-label="Zoom out"><Minus size={13} /></button>
        <button className="btn !p-1.5" onClick={reset} aria-label="Reset view"><LocateFixed size={13} /></button>
      </div>
    </div>
  );
}
