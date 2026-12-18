// Sea-lane network: open-water waypoints joined by great-circle legs, routed with Dijkstra.
// Closing a chokepoint removes its waypoint, so ships take the next-best real route (e.g. the Cape).

export type LatLon = [number, number];

export const R_KM = 6371;
const rad = (d: number) => (d * Math.PI) / 180;
export function haversineKm(a: LatLon, b: LatLon): number {
  const dLat = rad(b[0] - a[0]), dLon = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * R_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}
export const kmToNm = (km: number) => km / 1.852;

interface Wp { name: string; at: LatLon; dwell?: number }

export const WAYPOINTS: Record<string, Wp> = {
  // East Asia
  shanghai: { name: 'Shanghai', at: [30.9, 122.6] },
  ningbo: { name: 'Ningbo', at: [29.9, 122.4] },
  busan: { name: 'Busan', at: [34.9, 129.2] },
  kyushu_sw: { name: 'off Kyushu', at: [31.0, 128.5] },
  jp_south: { name: 'south of Japan', at: [30.0, 133.0] },
  tw_strait: { name: 'Taiwan Strait', at: [24.3, 119.7] },
  tw_east: { name: 'east of Taiwan', at: [24.0, 123.2] },
  tw_south: { name: 'Luzon Strait', at: [21.0, 121.1] },
  hongkong: { name: 'Hong Kong', at: [22.0, 114.4] },
  scs: { name: 'South China Sea', at: [12.0, 113.5] },
  // South-East Asia & Indian Ocean
  singapore: { name: 'Singapore', at: [1.2, 104.0] },
  malacca: { name: 'Strait of Malacca', at: [2.6, 101.2] },
  malacca_n: { name: 'Andaman Sea', at: [6.0, 97.6] },
  java: { name: 'Java Sea', at: [-3.0, 107.2] },
  sunda: { name: 'Sunda Strait', at: [-6.4, 105.2] },
  dondra: { name: 'off Sri Lanka', at: [5.4, 80.6] },
  mumbai: { name: 'Mumbai', at: [18.8, 72.6] },
  indian_s: { name: 'south Indian Ocean', at: [-20.0, 62.0] },
  // Middle East
  hormuz_out: { name: 'Gulf of Oman', at: [24.6, 58.9] },
  hormuz: { name: 'Strait of Hormuz', at: [26.5, 56.4] },
  jebel_ali: { name: 'Jebel Ali', at: [25.1, 55.0] },
  aden_e: { name: 'Gulf of Aden', at: [13.0, 51.5] },
  bab: { name: 'Bab-el-Mandeb', at: [12.6, 43.4] },
  red_sea: { name: 'Red Sea', at: [20.0, 38.6] },
  suez: { name: 'Suez Canal', at: [30.0, 32.55], dwell: 1 },
  port_said: { name: 'Port Said', at: [31.4, 32.4] },
  // Mediterranean & Europe
  med_e: { name: 'east Mediterranean', at: [33.8, 26.0] },
  sicily: { name: 'Strait of Sicily', at: [37.2, 11.4] },
  gibraltar: { name: 'Strait of Gibraltar', at: [35.95, -5.6] },
  stvincent: { name: 'Cape St Vincent', at: [36.5, -9.8] },
  finisterre: { name: 'Cape Finisterre', at: [43.2, -10.5] },
  ushant: { name: 'Ushant', at: [48.5, -6.0] },
  dover: { name: 'Dover Strait', at: [50.9, 1.4] },
  rotterdam: { name: 'Rotterdam', at: [52.0, 3.9] },
  hamburg: { name: 'Elbe', at: [54.0, 8.2] },
  // Africa
  cape: { name: 'Cape of Good Hope', at: [-35.4, 20.0] },
  atl_s: { name: 'off Namibia', at: [-18.0, 8.0] },
  guinea: { name: 'Gulf of Guinea', at: [2.0, -12.0] },
  dakar: { name: 'off Dakar', at: [14.5, -18.5] },
  canary: { name: 'off Morocco', at: [31.0, -13.0] },
  azores: { name: 'Azores', at: [36.5, -30.0] },
  mid_atl: { name: 'North Atlantic', at: [42.0, -45.0] },
  // Americas
  new_york: { name: 'New York', at: [40.3, -73.6] },
  savannah: { name: 'Savannah', at: [31.9, -80.6] },
  bahamas: { name: 'Florida Strait', at: [25.5, -79.6] },
  florida_s: { name: 'Florida Keys', at: [24.3, -82.0] },
  yucatan: { name: 'Yucatán Channel', at: [21.9, -85.6] },
  houston: { name: 'Houston', at: [29.2, -94.6] },
  windward: { name: 'Windward Passage', at: [20.0, -73.9] },
  colon: { name: 'Colón', at: [9.5, -79.9] },
  panama: { name: 'Panama Canal', at: [9.1, -79.7], dwell: 2 },
  balboa: { name: 'Gulf of Panama', at: [8.3, -79.4] },
  tehuantepec: { name: 'off Oaxaca', at: [13.5, -93.0] },
  cabo: { name: 'Cabo San Lucas', at: [22.5, -110.3] },
  la: { name: 'Los Angeles', at: [33.6, -118.3] },
};

const EDGES: [string, string][] = [
  ['shanghai', 'ningbo'], ['shanghai', 'jp_south'], ['ningbo', 'jp_south'], ['shanghai', 'busan'], ['busan', 'kyushu_sw'], ['kyushu_sw', 'jp_south'],
  ['shanghai', 'tw_strait'], ['ningbo', 'tw_strait'], ['shanghai', 'tw_east'], ['ningbo', 'tw_east'], ['busan', 'tw_east'],
  ['tw_strait', 'hongkong'], ['tw_strait', 'tw_south'], ['tw_east', 'tw_south'], ['tw_south', 'hongkong'], ['tw_south', 'scs'], ['hongkong', 'scs'],
  ['jp_south', 'la'], ['tw_south', 'la'], ['tw_strait', 'scs'],
  ['scs', 'singapore'], ['singapore', 'malacca'], ['malacca', 'malacca_n'], ['malacca_n', 'dondra'],
  ['singapore', 'java'], ['java', 'sunda'], ['sunda', 'dondra'], ['sunda', 'indian_s'], ['scs', 'java'],
  ['dondra', 'mumbai'], ['dondra', 'aden_e'], ['mumbai', 'aden_e'], ['dondra', 'hormuz_out'], ['mumbai', 'hormuz_out'], ['aden_e', 'hormuz_out'],
  ['hormuz_out', 'hormuz'], ['hormuz', 'jebel_ali'], ['dondra', 'indian_s'], ['indian_s', 'cape'],
  ['aden_e', 'bab'], ['bab', 'red_sea'], ['red_sea', 'suez'], ['suez', 'port_said'], ['port_said', 'med_e'], ['med_e', 'sicily'], ['sicily', 'gibraltar'],
  ['gibraltar', 'stvincent'], ['stvincent', 'finisterre'], ['finisterre', 'ushant'], ['ushant', 'dover'], ['dover', 'rotterdam'], ['rotterdam', 'hamburg'],
  ['cape', 'atl_s'], ['atl_s', 'guinea'], ['guinea', 'dakar'], ['dakar', 'canary'], ['canary', 'stvincent'], ['canary', 'finisterre'],
  ['stvincent', 'azores'], ['azores', 'mid_atl'], ['ushant', 'mid_atl'], ['mid_atl', 'new_york'], ['dakar', 'windward'],
  ['new_york', 'savannah'], ['savannah', 'bahamas'], ['bahamas', 'florida_s'], ['florida_s', 'yucatan'], ['florida_s', 'houston'], ['yucatan', 'houston'],
  ['windward', 'new_york'], ['windward', 'colon'], ['colon', 'yucatan'], ['windward', 'mid_atl'],
  ['colon', 'panama'], ['panama', 'balboa'], ['balboa', 'tehuantepec'], ['tehuantepec', 'cabo'], ['cabo', 'la'],
];

export interface Chokepoint { id: string; name: string; closes: string[]; at: LatLon; note: string }
export const CHOKEPOINTS: Chokepoint[] = [
  { id: 'red_sea', name: 'Red Sea / Bab-el-Mandeb', closes: ['bab'], at: WAYPOINTS.bab.at, note: 'Asia–Europe traffic diverts round the Cape of Good Hope' },
  { id: 'suez', name: 'Suez Canal', closes: ['suez'], at: WAYPOINTS.suez.at, note: 'A blockage like Ever Given (2021) forces the Cape route' },
  { id: 'panama', name: 'Panama Canal', closes: ['panama'], at: WAYPOINTS.panama.at, note: 'Drought draft limits (2023) cut daily transits' },
  { id: 'malacca', name: 'Strait of Malacca', closes: ['malacca'], at: WAYPOINTS.malacca.at, note: 'Diverts via Sunda Strait' },
  { id: 'hormuz', name: 'Strait of Hormuz', closes: ['hormuz'], at: WAYPOINTS.hormuz.at, note: 'Gulf energy and container traffic' },
  { id: 'taiwan', name: 'Taiwan Strait', closes: ['tw_strait'], at: WAYPOINTS.tw_strait.at, note: 'Ships route east of Taiwan' },
  { id: 'gibraltar', name: 'Strait of Gibraltar', closes: ['gibraltar'], at: WAYPOINTS.gibraltar.at, note: 'Mediterranean gateway' },
];

const ADJ: Record<string, { to: string; km: number }[]> = {};
for (const [a, b] of EDGES) {
  const km = haversineKm(WAYPOINTS[a].at, WAYPOINTS[b].at);
  (ADJ[a] ??= []).push({ to: b, km });
  (ADJ[b] ??= []).push({ to: a, km });
}

export interface SeaRoute { ok: boolean; wps: string[]; km: number; nm: number; days: number; via: string[] }

/** Shortest open-water route between two waypoints, avoiding closed waypoints. */
export function seaRoute(from: string, to: string, closed: Set<string>, speedKn: number): SeaRoute {
  if (from === to) return { ok: true, wps: [from], km: 0, nm: 0, days: 0, via: [] };
  const dist: Record<string, number> = { [from]: 0 };
  const prev: Record<string, string> = {};
  const done = new Set<string>();
  const todo = new Set<string>([from]);
  while (todo.size) {
    let u = ''; let best = Infinity;
    for (const k of todo) if (dist[k] < best) { best = dist[k]; u = k; }
    todo.delete(u); done.add(u);
    if (u === to) break;
    for (const e of ADJ[u] ?? []) {
      if (closed.has(e.to) || done.has(e.to)) continue;
      // canal queue & transit time counts as distance, so routing weighs it like sailing time
      const nd = dist[u] + e.km + (WAYPOINTS[e.to].dwell ?? 0) * speedKn * 24 * 1.852;
      if (nd < (dist[e.to] ?? Infinity)) { dist[e.to] = nd; prev[e.to] = u; todo.add(e.to); }
    }
  }
  if (dist[to] === undefined) return { ok: false, wps: [], km: Infinity, nm: Infinity, days: Infinity, via: [] };
  const wps = [to];
  while (wps[0] !== from) wps.unshift(prev[wps[0]]);
  const dwell = wps.reduce((s, w) => s + (WAYPOINTS[w].dwell ?? 0), 0);
  const km = dist[to] - dwell * speedKn * 24 * 1.852;
  const nm = kmToNm(km);
  const days = nm / (speedKn * 24) + dwell + 1; // +1 day berth & port handling
  // chokepoints passed, in sailing order
  const via = [...CHOKEPOINTS.map((c) => ({ id: c.id, at: wps.findIndex((w) => c.closes.includes(w)) })), { id: 'cape', at: wps.indexOf('cape') }]
    .filter((x) => x.at >= 0).sort((a, b) => a.at - b.at).map((x) => x.id);
  return { ok: true, wps, km, nm, days, via };
}

export const wpLonLat = (id: string): [number, number] => [WAYPOINTS[id].at[1], WAYPOINTS[id].at[0]];
