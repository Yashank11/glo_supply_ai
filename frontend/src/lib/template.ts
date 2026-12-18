import type { Twin } from './types';

// Default twin, built from the backend seed (TSMC, CATL, ASML, iPhone 17, EV battery network) and
// completed so every stocked SKU has a real inbound path. All numbers are editable in the Twin view.
export const TEMPLATE: Twin = {
  name: 'Electronics & EV battery network',
  nodes: [
    // tier-2 / tier-1 suppliers
    { id: 'asml', kind: 'supplier', name: 'ASML', city: 'Veldhoven', country: 'Netherlands', iso3: 'NLD', lat: 51.41, lon: 5.41, currency: 'EUR', ttr: 180, buffer: 0 },
    { id: 'tsmc', kind: 'supplier', name: 'TSMC Fab 18', city: 'Tainan', country: 'Taiwan', iso3: 'TWN', lat: 23.11, lon: 120.27, currency: 'TWD', ttr: 120, buffer: 21 },
    { id: 'ganfeng', kind: 'supplier', name: 'Ganfeng Lithium', city: 'Xinyu', country: 'China', iso3: 'CHN', lat: 27.82, lon: 114.92, currency: 'CNY', ttr: 45, buffer: 30 },
    { id: 'catl', kind: 'supplier', name: 'CATL GigaFactory', city: 'Ningde', country: 'China', iso3: 'CHN', lat: 26.66, lon: 119.55, currency: 'CNY', ttr: 60, buffer: 10 },
    // qualified alternates (not in active flows)
    { id: 'samsung', kind: 'supplier', name: 'Samsung Foundry', city: 'Pyeongtaek', country: 'South Korea', iso3: 'KOR', lat: 37.01, lon: 127.06, currency: 'KRW', ttr: 120, buffer: 21, alternateFor: ['IPH17', 'MBP14'], costIndex: 1.08 },
    { id: 'lges', kind: 'supplier', name: 'LG Energy Solution', city: 'Ochang', country: 'South Korea', iso3: 'KOR', lat: 36.71, lon: 127.43, currency: 'KRW', ttr: 60, buffer: 10, alternateFor: ['EVPACK'], costIndex: 1.06 },
    { id: 'panasonic', kind: 'supplier', name: 'Panasonic Energy', city: 'Osaka', country: 'Japan', iso3: 'JPN', lat: 34.69, lon: 135.5, currency: 'JPY', ttr: 60, buffer: 10, alternateFor: ['EVPACK'], costIndex: 1.12 },
    // assembly
    { id: 'sh_assembly', kind: 'factory', name: 'Shanghai Assembly Plant', city: 'Shanghai', country: 'China', iso3: 'CHN', lat: 31.23, lon: 121.47, currency: 'CNY', ttr: 45, buffer: 7 },
    // ports
    { id: 'p_shanghai', kind: 'port', name: 'Port of Shanghai', city: 'Shanghai', country: 'China', iso3: 'CHN', lat: 30.63, lon: 122.07, ttr: 14, buffer: 0, sea: 'shanghai', alternates: ['p_ningbo'] },
    { id: 'p_ningbo', kind: 'port', name: 'Ningbo-Zhoushan Port', city: 'Ningbo', country: 'China', iso3: 'CHN', lat: 29.87, lon: 121.55, ttr: 14, buffer: 0, sea: 'ningbo', alternates: ['p_shanghai'] },
    { id: 'p_singapore', kind: 'port', name: 'Port of Singapore', city: 'Singapore', country: 'Singapore', iso3: 'SGP', lat: 1.26, lon: 103.83, ttr: 10, buffer: 0, sea: 'singapore' },
    { id: 'p_rotterdam', kind: 'port', name: 'Port of Rotterdam', city: 'Rotterdam', country: 'Netherlands', iso3: 'NLD', lat: 51.95, lon: 4.14, ttr: 10, buffer: 0, sea: 'rotterdam' },
    { id: 'p_la', kind: 'port', name: 'Port of Los Angeles', city: 'Los Angeles', country: 'USA', iso3: 'USA', lat: 33.74, lon: -118.26, ttr: 10, buffer: 0, sea: 'la' },
    { id: 'p_houston', kind: 'port', name: 'Port Houston', city: 'Houston', country: 'USA', iso3: 'USA', lat: 29.68, lon: -95.0, ttr: 10, buffer: 0, sea: 'houston' },
    // distribution centres
    { id: 'dc_na', kind: 'warehouse', name: 'North America West DC', city: 'Oakland', country: 'USA', iso3: 'USA', lat: 37.8, lon: -122.27, ttr: 21, buffer: 0 },
    { id: 'dc_eu', kind: 'warehouse', name: 'European Central Hub', city: 'Frankfurt', country: 'Germany', iso3: 'DEU', lat: 50.11, lon: 8.68, ttr: 21, buffer: 0 },
    { id: 'dc_ap', kind: 'warehouse', name: 'Asia Pacific Logistics Center', city: 'Singapore', country: 'Singapore', iso3: 'SGP', lat: 1.35, lon: 103.81, ttr: 21, buffer: 0 },
    { id: 'dc_gulf', kind: 'warehouse', name: 'Gulf Coast Battery Hub', city: 'Houston', country: 'USA', iso3: 'USA', lat: 29.76, lon: -95.37, ttr: 21, buffer: 0 },
    // customers
    { id: 'c_us', kind: 'customer', name: 'Apple Retail US', city: 'Cupertino', country: 'USA', iso3: 'USA', lat: 37.33, lon: -122.03, ttr: 7, buffer: 0 },
    { id: 'c_eu', kind: 'customer', name: 'Apple Retail EU', city: 'Munich', country: 'Germany', iso3: 'DEU', lat: 48.14, lon: 11.58, ttr: 7, buffer: 0 },
    { id: 'c_ap', kind: 'customer', name: 'Apple Retail APAC', city: 'Singapore', country: 'Singapore', iso3: 'SGP', lat: 1.3, lon: 103.84, ttr: 7, buffer: 0 },
    { id: 'c_tesla', kind: 'customer', name: 'Tesla Gigafactory Texas', city: 'Austin', country: 'USA', iso3: 'USA', lat: 30.22, lon: -97.62, ttr: 7, buffer: 0 },
  ],
  lanes: [
    { id: 'l_asml_tsmc', from: 'asml', to: 'tsmc', mode: 'air', days: 2, cost: 0, lag: 120, note: 'Litho tools & spares: an outage bites only after ~120 days' },
    { id: 'l_tsmc_sha', from: 'tsmc', to: 'sh_assembly', mode: 'air', days: 1, cost: 0.4 },
    { id: 'l_sha_pvg', from: 'sh_assembly', to: 'p_shanghai', mode: 'road', days: 0.5, cost: 0.08 },
    { id: 'l_pvg_la', from: 'p_shanghai', to: 'p_la', mode: 'ocean', cost: 1.5 },
    { id: 'l_pvg_rtm', from: 'p_shanghai', to: 'p_rotterdam', mode: 'ocean', cost: 2.0 },
    { id: 'l_pvg_sin', from: 'p_shanghai', to: 'p_singapore', mode: 'ocean', cost: 0.9 },
    { id: 'l_la_dcna', from: 'p_la', to: 'dc_na', mode: 'road', days: 1, cost: 0.3 },
    { id: 'l_rtm_dceu', from: 'p_rotterdam', to: 'dc_eu', mode: 'road', days: 1.5, cost: 0.4 },
    { id: 'l_sin_dcap', from: 'p_singapore', to: 'dc_ap', mode: 'road', days: 0.3, cost: 0.1 },
    { id: 'l_dcna_cus', from: 'dc_na', to: 'c_us', mode: 'road', days: 0.5, cost: 0.2 },
    { id: 'l_dceu_ceu', from: 'dc_eu', to: 'c_eu', mode: 'road', days: 0.5, cost: 0.25 },
    { id: 'l_dcap_cap', from: 'dc_ap', to: 'c_ap', mode: 'road', days: 0.3, cost: 0.1 },
    { id: 'l_gan_catl', from: 'ganfeng', to: 'catl', mode: 'rail', days: 2, cost: 2 },
    { id: 'l_catl_ngb', from: 'catl', to: 'p_ningbo', mode: 'road', days: 0.8, cost: 6 },
    { id: 'l_ngb_hou', from: 'p_ningbo', to: 'p_houston', mode: 'ocean', cost: 55 },
    { id: 'l_hou_dcg', from: 'p_houston', to: 'dc_gulf', mode: 'road', days: 0.5, cost: 8 },
    { id: 'l_dcg_tsla', from: 'dc_gulf', to: 'c_tesla', mode: 'road', days: 0.6, cost: 20 },
  ],
  products: [
    { sku: 'IPH17', name: 'iPhone 17 Pro', cost: 450, price: 1199, color: '#ff5ca8', airCost: 6,
      materials: [{ name: 'semiconductors', share: 0.35 }, { name: 'aluminum', share: 0.06 }, { name: 'cobalt', share: 0.03 }, { name: 'copper', share: 0.02 }],
      costShares: [{ node: 'tsmc', share: 0.3 }, { node: 'sh_assembly', share: 0.12 }] },
    { sku: 'MBP14', name: 'MacBook Pro M4', cost: 850, price: 1999, color: '#3fb6f2', airCost: 14,
      materials: [{ name: 'semiconductors', share: 0.3 }, { name: 'aluminum', share: 0.08 }, { name: 'copper', share: 0.02 }],
      costShares: [{ node: 'tsmc', share: 0.25 }, { node: 'sh_assembly', share: 0.1 }] },
    { sku: 'EVPACK', name: 'Silicon-anode EV battery pack', cost: 3200, price: 5500, color: '#a98bff', airCost: 600,
      materials: [{ name: 'lithium', share: 0.25 }, { name: 'graphite', share: 0.06 }, { name: 'cobalt', share: 0.05 }, { name: 'copper', share: 0.04 }],
      costShares: [{ node: 'catl', share: 0.7 }, { node: 'ganfeng', share: 0.15 }] },
  ],
  flows: [
    { id: 'f_iph_na', sku: 'IPH17', path: ['asml', 'tsmc', 'sh_assembly', 'p_shanghai', 'p_la', 'dc_na', 'c_us'], onHand: 45000, safety: 15000, demand: 1500 },
    { id: 'f_iph_eu', sku: 'IPH17', path: ['asml', 'tsmc', 'sh_assembly', 'p_shanghai', 'p_rotterdam', 'dc_eu', 'c_eu'], onHand: 25200, safety: 9000, demand: 900 },
    { id: 'f_mbp_na', sku: 'MBP14', path: ['asml', 'tsmc', 'sh_assembly', 'p_shanghai', 'p_la', 'dc_na', 'c_us'], onHand: 16800, safety: 6000, demand: 600 },
    { id: 'f_mbp_ap', sku: 'MBP14', path: ['asml', 'tsmc', 'sh_assembly', 'p_shanghai', 'p_singapore', 'dc_ap', 'c_ap'], onHand: 21000, safety: 7000, demand: 700 },
    { id: 'f_ev_tx', sku: 'EVPACK', path: ['ganfeng', 'catl', 'p_ningbo', 'p_houston', 'dc_gulf', 'c_tesla'], onHand: 8750, safety: 2500, demand: 250 },
  ],
  overlays: {
    TWN: { pts: 30, why: 'Cross-strait tension and blockade risk; not captured by the World Bank stability index' },
    CHN: { pts: 20, why: 'Export controls, tariffs and sanctions exposure' },
    KOR: { pts: 8, why: 'Peninsula tension' },
  },
  params: {
    speedKn: 17,
    backorder: 0.3,
    passThrough: 0.25,
    recoverySurge: 0.25,
    divertShare: 0.7,
    weights: { geo: 0.35, logistics: 0.2, hazard: 0.3, weather: 0.15 },
  },
};
