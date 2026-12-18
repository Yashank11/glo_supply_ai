import type { Scenario } from './types';

// Calibrated to real events where possible; every number is editable in the scenario builder.
export const PRESETS: (Scenario & { blurb: string })[] = [
  { id: 'p_redsea', name: 'Red Sea closure', horizon: 120, blurb: 'Houthi attacks (2024) sent Asia–Europe ships round the Cape for months.',
    shocks: [{ id: 'a', type: 'chokepoint', target: 'red_sea', start: 0, days: 60, pct: 0 }] },
  { id: 'p_taiwan', name: 'Taiwan Strait blockade', horizon: 120, blurb: 'Strait closed and Taiwanese exports halted for a quarter.',
    shocks: [{ id: 'a', type: 'chokepoint', target: 'taiwan', start: 0, days: 90, pct: 0 }, { id: 'b', type: 'node', target: 'tsmc', start: 0, days: 90, pct: 0 }] },
  { id: 'p_panama', name: 'Panama drought', horizon: 120, blurb: 'Gatun Lake levels (2023) cut transits; ships detour via Suez.',
    shocks: [{ id: 'a', type: 'chokepoint', target: 'panama', start: 0, days: 45, pct: 0 }] },
  { id: 'p_shanghai', name: 'Shanghai lockdown', horizon: 120, blurb: 'City-wide lockdown (2022): plant shut, port running on diversion.',
    shocks: [{ id: 'a', type: 'node', target: 'p_shanghai', start: 0, days: 21, pct: 0 }, { id: 'b', type: 'node', target: 'sh_assembly', start: 0, days: 21, pct: 0 }] },
  { id: 'p_quake', name: 'Fab earthquake', horizon: 150, blurb: 'Major quake near Tainan; cleanroom recertification takes months.',
    shocks: [{ id: 'a', type: 'node', target: 'tsmc', start: 5, days: 75, pct: 0 }] },
  { id: 'p_lithium', name: 'Lithium price spike', horizon: 120, blurb: 'Lithium carbonate rose ~5x in 2021–22.',
    shocks: [{ id: 'a', type: 'commodity', target: 'lithium', start: 0, days: 120, pct: 60 }] },
  { id: 'p_launch', name: 'Launch-week demand', horizon: 90, blurb: 'iPhone launch demand +45% for a month on top of a Red Sea detour.',
    shocks: [{ id: 'a', type: 'demand', target: 'IPH17', start: 10, days: 30, pct: 45 }, { id: 'b', type: 'chokepoint', target: 'red_sea', start: 0, days: 60, pct: 0 }] },
  { id: 'p_fx', name: 'Asian FX squeeze', horizon: 120, blurb: 'TWD and CNY strengthen 8% against the dollar.',
    shocks: [{ id: 'a', type: 'fx', target: 'TWD', start: 0, days: 120, pct: 8 }, { id: 'b', type: 'fx', target: 'CNY', start: 0, days: 120, pct: 8 }] },
];
