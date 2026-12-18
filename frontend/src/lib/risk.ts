// Transparent node risk score, 0-100, from four parts you can see and re-weight:
//  geo       World Bank WGI Political Stability (-2.5..2.5), rescaled, plus the analyst overlay
//  logistics World Bank Logistics Performance Index (1..5), rescaled; unknown counts as 40
//  hazard    strongest live hazard exposure (USGS / GDACS) within reach of the node
//  weather   worst 3-day forecast score (gusts, rain, waves)
// geo + logistics give the structural baseline; hazard + weather lift it (see combine()).
import type { Twin, TwinNode } from './types';
import type { Exposure, NodeWx } from './signals';

export interface Country { name: string; pv: number | null; pvYear?: number; lpi: number | null; lpiYear?: number }
export interface Indicators { source: string; fetched: string; countries: Record<string, Country>; atlas: Record<string, string> }

let pending: Promise<Indicators> | null = null;
export const loadIndicators = () =>
  (pending ??= fetch(`${import.meta.env.BASE_URL}data/country_indicators.json`).then((r) => r.json()));

export interface RiskParts { geo: number; logistics: number; hazard: number; weather: number; structural: number; live: number; total: number; why: string[] }
const clamp = (x: number) => Math.max(0, Math.min(100, x));

export const geoScore = (iso3: string, ind: Indicators | null, twin: Twin) => {
  const c = ind?.countries[iso3];
  const base = c?.pv != null ? ((2.5 - c.pv) / 5) * 100 : 50;
  return clamp(base + (twin.overlays[iso3]?.pts ?? 0));
};

export function nodeRisk(n: TwinNode, twin: Twin, ind: Indicators | null, exp: Exposure[], wx: NodeWx[]): RiskParts {
  const c = ind?.countries[n.iso3];
  const why: string[] = [];
  const pvBase = c?.pv != null ? ((2.5 - c.pv) / 5) * 100 : 50;
  const ov = twin.overlays[n.iso3];
  const geo = clamp(pvBase + (ov?.pts ?? 0));
  why.push(c?.pv != null ? `Political stability ${c.pv >= 0 ? '+' : ''}${c.pv.toFixed(2)} (WGI ${c.pvYear}) → ${pvBase.toFixed(0)}` : 'No stability data → 50');
  if (ov) why.push(`Analyst overlay +${ov.pts}: ${ov.why}`);
  const logistics = c?.lpi != null ? clamp(((5 - c.lpi) / 4) * 100) : 40;
  why.push(c?.lpi != null ? `Logistics Performance Index ${c.lpi.toFixed(1)}/5 (${c.lpiYear}) → ${logistics.toFixed(0)}` : 'No LPI data → 40');
  const e = exp.filter((x) => x.node.id === n.id);
  const hazard = e[0]?.score ?? 0;
  if (e[0]) why.push(`${e[0].hazard.title} ${Math.round(e[0].km)} km away → ${hazard}`);
  const w = wx.find((x) => x.id === n.id);
  const weather = w?.score ?? 0;
  const worst = w?.days.slice(0, 3).sort((a, b) => b.score - a.score)[0];
  if (worst && worst.score > 0) why.push(`${worst.date}: ${worst.why.join(', ')}`);
  const { structural, live, total } = combine(twin, geo, logistics, hazard, weather);
  return { geo, logistics, hazard, weather, structural, live, total, why };
}

/** Structural risk (geo, logistics) is the baseline; live hazard and weather can only raise it:
 *  total = S + (100 − S) × L, so a calm week never makes a fragile country look safe. */
export function combine(twin: Twin, geo: number, logistics: number, hazard: number, weather: number) {
  const W = twin.params.weights;
  const structural = (W.geo * geo + W.logistics * logistics) / (W.geo + W.logistics || 1);
  const live = (W.hazard * hazard + W.weather * weather) / (100 * (W.hazard + W.weather || 1));
  return { structural, live, total: structural + (100 - structural) * live };
}

export const riskBand = (x: number) => (x >= 60 ? 'stop' : x >= 40 ? 'sign' : 'go');

/** Herfindahl-Hirschman index of supplier spend by country (0-10000). */
export function concentration(twin: Twin) {
  const spend = new Map<string, number>();
  for (const f of twin.flows) {
    const p = twin.products.find((x) => x.sku === f.sku); if (!p) continue;
    for (const c of p.costShares) {
      const n = twin.nodes.find((x) => x.id === c.node); if (!n) continue;
      spend.set(n.country, (spend.get(n.country) ?? 0) + c.share * p.cost * f.demand);
    }
  }
  const total = [...spend.values()].reduce((a, b) => a + b, 0) || 1;
  const shares = [...spend.entries()].map(([country, v]) => ({ country, share: v / total })).sort((a, b) => b.share - a.share);
  return { hhi: Math.round(shares.reduce((a, s) => a + (s.share * 100) ** 2, 0)), shares, spendPerDay: total };
}
