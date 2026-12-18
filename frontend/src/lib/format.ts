import type { NodeKind } from './types';

// Formatting & colour helpers shared by the views.
export const toneOf = (x: number) => (x >= 60 ? 'text-stop' : x >= 40 ? 'text-sign' : 'text-go');
export const colorOf = (x: number) => (x >= 60 ? 'var(--color-stop)' : x >= 40 ? 'var(--color-sign)' : 'var(--color-go)');
export const KIND_LABEL: Record<NodeKind, string> = { supplier: 'Supplier', factory: 'Factory', port: 'Port', warehouse: 'DC', customer: 'Customer' };
export const money = (n: number) => {
  const a = Math.abs(n), s = n < 0 ? '−' : '';
  if (a >= 1e9) return `${s}$${(a / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${s}$${(a / 1e6).toFixed(1)}M`;
  if (a >= 1e3) return `${s}$${(a / 1e3).toFixed(0)}k`;
  return `${s}$${a.toFixed(0)}`;
};
export const int = (n: number) => Math.round(n).toLocaleString('en-US');
export const code = (city: string) => city.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase();
