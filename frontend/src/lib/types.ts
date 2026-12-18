export type NodeKind = 'supplier' | 'factory' | 'port' | 'warehouse' | 'customer';
export type Mode = 'ocean' | 'air' | 'road' | 'rail';

export interface TwinNode {
  id: string;
  kind: NodeKind;
  name: string;
  city: string;
  country: string;
  iso3: string;
  lat: number;
  lon: number;
  currency?: string;
  /** time to recover after a full outage, days (editable assumption) */
  ttr: number;
  /** days the node can keep shipping if everything upstream stops (input / WIP inventory) */
  buffer: number;
  /** sea-lane waypoint for ports */
  sea?: string;
  /** nearby ports that can take diverted volume */
  alternates?: string[];
  /** qualified-but-unused supplier: SKUs it could supply and its cost index vs. incumbent */
  alternateFor?: string[];
  costIndex?: number;
}

export interface Lane {
  id: string;
  from: string;
  to: string;
  mode: Mode;
  /** transit days for non-ocean lanes (ocean days come from sea routing) */
  days?: number;
  /** freight cost per unit, USD */
  cost: number;
  /** dependency lanes (e.g. tools & spares) delay how fast an upstream outage bites */
  lag?: number;
  note?: string;
}

export interface Material { name: string; share: number }

export interface Product {
  sku: string;
  name: string;
  cost: number;
  price: number;
  color: string;
  /** extra cost per unit to air-freight instead of sea */
  airCost: number;
  /** share of unit cost spent on each raw material */
  materials: Material[];
  /** share of unit cost paid to a node, in that node's currency */
  costShares: { node: string; share: number }[];
}

/** One SKU replenishing one distribution centre along an ordered path of node ids. */
export interface Flow {
  id: string;
  sku: string;
  path: string[];
  onHand: number;
  safety: number;
  demand: number;
}

export interface Params {
  speedKn: number;
  backorder: number;
  passThrough: number;
  recoverySurge: number;
  divertShare: number;
  weights: { geo: number; logistics: number; hazard: number; weather: number };
}

export interface Twin {
  name: string;
  nodes: TwinNode[];
  lanes: Lane[];
  products: Product[];
  flows: Flow[];
  /** analyst overlay: extra geopolitical risk points per ISO3 country, with the reason */
  overlays: Record<string, { pts: number; why: string }>;
  params: Params;
}

export type ShockType = 'chokepoint' | 'node' | 'demand' | 'commodity' | 'fx';
export interface Shock {
  id: string;
  type: ShockType;
  /** chokepoint id, node id, sku ('*' = all), material or currency */
  target: string;
  start: number;
  days: number;
  pct: number;
}
export interface Scenario { id: string; name: string; shocks: Shock[]; horizon: number }
