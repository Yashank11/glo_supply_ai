export type View = 'network' | 'stress' | 'resilience' | 'signals' | 'sourcing' | 'ask' | 'twin';
export const VIEWS: { id: View; label: string }[] = [
  { id: 'network', label: 'Network' }, { id: 'stress', label: 'Stress test' }, { id: 'resilience', label: 'Resilience' },
  { id: 'signals', label: 'Signals' }, { id: 'sourcing', label: 'Sourcing' }, { id: 'ask', label: 'Ask' }, { id: 'twin', label: 'Twin' },
];
