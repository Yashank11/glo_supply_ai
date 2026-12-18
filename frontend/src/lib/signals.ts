// Live signals, all called straight from the browser (each API sends CORS headers):
// USGS earthquakes, GDACS disaster alerts, Open-Meteo weather + marine, GDELT news, open.er-api FX.
// Responses are cached for 15 minutes so reloads don't hammer free public APIs.
import type { TwinNode } from './types';
import { haversineKm } from './geo';

const TTL = 15 * 60 * 1000;
const FAIL_TTL = 2 * 60 * 1000; // remember failures briefly so reloads don't retry a rate-limited API
async function cached<T>(key: string, fn: () => Promise<T>, force = false): Promise<{ data: T; at: number }> {
  const k = `supplytwin.sig.${key}`;
  if (!force) {
    try {
      const raw = localStorage.getItem(k);
      if (raw) { const v = JSON.parse(raw); if (Date.now() - v.at < TTL) return v; }
      const f = localStorage.getItem(`${k}.fail`);
      if (f) { const v = JSON.parse(f); if (Date.now() - v.at < FAIL_TTL) { if (raw) return JSON.parse(raw); throw new Error(v.msg); } }
    } catch (e) { if (e instanceof Error && !(e instanceof SyntaxError)) throw e; }
  }
  try {
    const data = await fn();
    const v = { data, at: Date.now() };
    try { localStorage.setItem(k, JSON.stringify(v)); localStorage.removeItem(`${k}.fail`); } catch { /* quota */ }
    return v;
  } catch (e) {
    try { localStorage.setItem(`${k}.fail`, JSON.stringify({ at: Date.now(), msg: (e as Error).message })); } catch { /* quota */ }
    // keep showing the last good data (its timestamp tells the user how old it is)
    try { const raw = localStorage.getItem(k); if (raw) return JSON.parse(raw); } catch { /* ignore */ }
    throw e;
  }
}
async function getJson(url: string, ms = 15000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal });
    if (!r.ok) throw new Error(`${r.status}`);
    return await r.json();
  } finally { clearTimeout(t); }
}

// ------------------------------------------------------------------ hazards
export type HazardType = 'EQ' | 'TC' | 'FL' | 'VO' | 'WF' | 'DR';
export interface Hazard {
  id: string;
  type: HazardType;
  source: 'USGS' | 'GDACS';
  title: string;
  lat: number;
  lon: number;
  level: 'green' | 'orange' | 'red';
  mag?: number;
  severity?: string;
  from: string;
  url?: string;
}
export const HAZARD_LABEL: Record<HazardType, string> = { EQ: 'Earthquake', TC: 'Tropical cyclone', FL: 'Flood', VO: 'Volcano', WF: 'Wildfire', DR: 'Drought' };

async function usgs(): Promise<Hazard[]> {
  const j = await getJson('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson');
  return (j.features ?? []).map((f: { id: string; properties: { mag: number; place: string; time: number; url: string; alert?: string }; geometry: { coordinates: number[] } }) => ({
    id: `usgs-${f.id}`, type: 'EQ' as const, source: 'USGS' as const,
    title: `M${f.properties.mag.toFixed(1)} ${f.properties.place ?? ''}`.trim(),
    lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], mag: f.properties.mag,
    level: f.properties.mag >= 7 ? 'red' : f.properties.mag >= 6 ? 'orange' : 'green',
    from: new Date(f.properties.time).toISOString(), url: f.properties.url,
  }));
}

async function gdacs(): Promise<Hazard[]> {
  const j = await getJson('https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH?eventlist=TC;FL;VO;WF;DR&alertlevel=Orange;Red', 35000);
  const cutoff = Date.now() - 10 * 86400000;
  type GF = { properties: { eventtype: HazardType; eventid: number; name: string; alertlevel: string; fromdate: string; todate: string; iscurrent: string; severitydata?: { severitytext?: string }; url?: { report?: string } }; geometry: { coordinates: number[] } };
  return (j.features ?? [])
    .filter((f: GF) => String(f.properties.iscurrent) === 'true' || Date.parse(f.properties.todate) > cutoff)
    .map((f: GF) => ({
      id: `gdacs-${f.properties.eventtype}-${f.properties.eventid}`, type: f.properties.eventtype, source: 'GDACS' as const,
      title: f.properties.name, lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1],
      level: (f.properties.alertlevel ?? 'green').toLowerCase() as Hazard['level'],
      severity: f.properties.severitydata?.severitytext, from: f.properties.fromdate, url: f.properties.url?.report,
    }));
}

// GDACS drought names list every country touched; keep the first three
const shortName = (t: HazardType, name: string) => {
  const parts = (name ?? '').replace(/^Drought in /i, '').split(/,\s*/);
  if (t !== 'DR' || parts.length <= 3) return name;
  return `Drought in ${parts.slice(0, 3).join(', ')} +${parts.length - 3} more`;
};

export async function loadHazards(force = false) {
  const [q, g] = await Promise.allSettled([cached('usgs', usgs, force), cached('gdacs', gdacs, force)]);
  return {
    hazards: [...(q.status === 'fulfilled' ? q.value.data : []), ...(g.status === 'fulfilled' ? g.value.data.map((h) => ({ ...h, title: shortName(h.type, h.title) })) : [])],
    ok: { usgs: q.status === 'fulfilled', gdacs: g.status === 'fulfilled' },
    at: Math.min(q.status === 'fulfilled' ? q.value.at : Date.now(), g.status === 'fulfilled' ? g.value.at : Date.now()),
  };
}

/** Reach of a hazard in km and its peak score (0-100). */
export function hazardReach(h: Hazard): { km: number; peak: number } {
  if (h.type === 'EQ') { const m = h.mag ?? 5; return { km: 100 * 2 ** (m - 5), peak: m >= 7 ? 95 : m >= 6 ? 75 : m >= 5 ? 45 : 25 }; }
  const red = h.level === 'red';
  switch (h.type) {
    case 'TC': return { km: red ? 800 : 600, peak: red ? 95 : 70 };
    case 'FL': return { km: 300, peak: red ? 80 : 55 };
    case 'VO': return { km: 150, peak: red ? 70 : 45 };
    case 'WF': return { km: 120, peak: red ? 55 : 35 };
    default: return { km: 900, peak: red ? 40 : 25 }; // drought: slow, wide (canal draft, hydropower)
  }
}

export interface Exposure { hazard: Hazard; node: TwinNode; km: number; score: number }
export function exposures(nodes: TwinNode[], hazards: Hazard[]): Exposure[] {
  const out: Exposure[] = [];
  for (const h of hazards) {
    const { km: reach, peak } = hazardReach(h);
    for (const n of nodes) {
      if (n.kind === 'customer') continue;
      const km = haversineKm([n.lat, n.lon], [h.lat, h.lon]);
      if (km > reach) continue;
      out.push({ hazard: h, node: n, km, score: Math.round(peak * Math.sqrt(1 - km / reach)) });
    }
  }
  return out.sort((a, b) => b.score - a.score);
}

// ------------------------------------------------------------------ weather + sea state
export interface DayWx { date: string; gust: number; rain: number; wave?: number; score: number; why: string[] }
export interface NodeWx { id: string; days: DayWx[]; score: number }

// Thresholds aim at operational impact, not "windy": quay cranes typically stop around
// 70-90 km/h gusts, pilots stop boarding in 4-6 m seas, 100+ mm/day floods yards and roads.
const wxScore = (gust: number, rain: number, wave?: number) => {
  const why: string[] = []; let s = 0;
  if (gust >= 100) { s = Math.max(s, 85); why.push(`gusts ${gust.toFixed(0)} km/h: storm-force`); }
  else if (gust >= 85) { s = Math.max(s, 60); why.push(`gusts ${gust.toFixed(0)} km/h: crane stoppage likely`); }
  else if (gust >= 70) { s = Math.max(s, 35); why.push(`strong gusts ${gust.toFixed(0)} km/h`); }
  if (rain >= 120) { s = Math.max(s, 65); why.push(`${rain.toFixed(0)} mm rain: flooding risk`); }
  else if (rain >= 60) { s = Math.max(s, 35); why.push(`heavy rain ${rain.toFixed(0)} mm`); }
  if (wave !== undefined) {
    if (wave >= 7) { s = Math.max(s, 85); why.push(`waves ${wave.toFixed(1)} m: port likely closed to pilots`); }
    else if (wave >= 5) { s = Math.max(s, 60); why.push(`waves ${wave.toFixed(1)} m: pilotage at risk`); }
    else if (wave >= 3.5) { s = Math.max(s, 35); why.push(`swell ${wave.toFixed(1)} m`); }
  }
  return { score: s, why };
};

type RawDay = { date: string; gust: number; rain: number; wave?: number };
export async function loadWeather(nodes: TwinNode[], force = false) {
  const sites = nodes.filter((n) => n.kind !== 'customer');
  const ports = sites.filter((n) => n.kind === 'port');
  const key = `wx2-${sites.map((n) => `${n.id}@${n.lat.toFixed(1)},${n.lon.toFixed(1)}`).join(',')}`.slice(0, 240);
  // cache raw forecasts only, so scoring changes apply immediately
  const raw = await cached(key, async () => {
    const lat = sites.map((n) => n.lat.toFixed(2)).join(','), lon = sites.map((n) => n.lon.toFixed(2)).join(',');
    const wx = await getJson(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=wind_gusts_10m_max,precipitation_sum&forecast_days=7&timezone=UTC`);
    let marine: { daily?: { wave_height_max?: (number | null)[] } }[] = [];
    if (ports.length) {
      try {
        const m = await getJson(`https://marine-api.open-meteo.com/v1/marine?latitude=${ports.map((n) => n.lat.toFixed(2)).join(',')}&longitude=${ports.map((n) => n.lon.toFixed(2)).join(',')}&daily=wave_height_max&forecast_days=7`);
        marine = Array.isArray(m) ? m : [m];
      } catch { /* marine optional */ }
    }
    const arr = Array.isArray(wx) ? wx : [wx];
    return sites.map((n, i) => {
      const d = arr[i]?.daily ?? {};
      const pi = ports.indexOf(n);
      const waves = pi >= 0 ? marine[pi]?.daily?.wave_height_max : undefined;
      const days: RawDay[] = (d.time ?? []).map((date: string, k: number) => ({
        date, gust: d.wind_gusts_10m_max?.[k] ?? 0, rain: d.precipitation_sum?.[k] ?? 0, wave: waves?.[k] ?? undefined,
      }));
      return { id: n.id, days };
    });
  }, force);
  const data = raw.data.map((n): NodeWx => {
    const days: DayWx[] = n.days.map((d) => ({ ...d, ...wxScore(d.gust, d.rain, d.wave) }));
    return { id: n.id, days, score: Math.max(0, ...days.slice(0, 3).map((x) => x.score)) };
  });
  return { data, at: raw.at };
}

// ------------------------------------------------------------------ news (GDELT DOC 2.0)
export interface News { title: string; url: string; domain: string; country: string; seen: string; tag: string; nodes: string[] }
const TAGS: [RegExp, string][] = [
  [/earthquake|quake|tremor/i, 'Earthquake'], [/typhoon|cyclone|hurricane|storm/i, 'Storm'], [/flood/i, 'Flood'],
  [/strike|walkout|union/i, 'Strike'], [/tariff|duty|anti-dumping/i, 'Tariff'], [/sanction|export control|ban/i, 'Sanctions'],
  [/blockade|military|missile|houthi|attack|war/i, 'Conflict'], [/fire|explosion|blast/i, 'Fire'], [/shortage|supply crunch/i, 'Shortage'],
  [/congestion|backlog|delay/i, 'Congestion'], [/cyber|ransomware|hack/i, 'Cyber'],
];
export async function loadNews(nodes: TwinNode[], force = false) {
  // GDELT rejects terms under 3 letters and AND-inside-OR groups; keep each group a flat OR list.
  const active = nodes.filter((n) => !n.alternateFor);
  const words = [
    ...active.filter((n) => n.kind === 'supplier').map((n) => n.name.split(' ')[0]),
    ...active.filter((n) => n.kind === 'port').map((n) => n.city),
  ].filter((w) => w.replace(/[^A-Za-z]/g, '').length >= 4);
  const terms = [...new Set(words)].slice(0, 9).map((w) => (/\s|-/.test(w) ? `"${w}"` : w));
  terms.push('"Red Sea"', '"Panama Canal"');
  const q = `(${terms.join(' OR ')}) (shipping OR port OR strike OR disruption OR shortage) sourcelang:english`;
  const url = `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(q)}&mode=artlist&format=json&maxrecords=40&sort=datedesc&timespan=7d`;
  return cached('gdelt', async () => {
    let r: Response;
    try { r = await fetch(url); } catch { throw new Error('rate-limited or offline'); } // 429s come without CORS headers
    const text = await r.text();
    if (r.status === 429 || /limit requests/i.test(text)) throw new Error('rate-limited, retry shortly');
    if (!text.trim()) return [] as News[]; // GDELT answers an empty body when nothing matches
    if (!text.trim().startsWith('{')) throw new Error(text.slice(0, 60)); // plain-text errors
    const j = JSON.parse(text);
    const seen = new Set<string>();
    return (j.articles ?? []).filter((a: { title: string }) => { const k = a.title.toLowerCase().slice(0, 60); if (seen.has(k)) return false; seen.add(k); return true; })
      .map((a: { title: string; url: string; domain: string; sourcecountry: string; seendate: string }): News => {
        const tag = TAGS.find(([re]) => re.test(a.title))?.[1] ?? 'News';
        const lower = a.title.toLowerCase();
        const hit = nodes.filter((n) => lower.includes(n.name.toLowerCase().replace(/^port of /, '').split(' ')[0]) || lower.includes(n.country.toLowerCase())).map((n) => n.id);
        return { title: a.title, url: a.url, domain: a.domain, country: a.sourcecountry, seen: a.seendate, tag, nodes: hit };
      });
  }, force);
}

// ------------------------------------------------------------------ FX
export async function loadFx(force = false) {
  return cached('fx', async () => {
    const j = await getJson('https://open.er-api.com/v6/latest/USD');
    if (j.result !== 'success') throw new Error('fx');
    return { rates: j.rates as Record<string, number>, updated: j.time_last_update_utc as string };
  }, force);
}
