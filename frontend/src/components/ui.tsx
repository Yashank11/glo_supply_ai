import type { ReactNode } from 'react';
import { Ship, Plane, Truck, TrainFront, Factory, Warehouse, Store, Cpu, Anchor } from 'lucide-react';
import type { Mode, NodeKind } from '../lib/types';

/** Split-flap text: each character flips in when the value changes. */
export function Flap({ text, len, tone = 'chalk' }: { text: string; len?: number; tone?: 'chalk' | 'sign' | 'go' | 'stop' | 'info' }) {
  const s = (len ? text.padEnd(len).slice(0, len) : text).toUpperCase();
  const color = { chalk: 'text-chalk', sign: 'text-sign', go: 'text-go', stop: 'text-stop', info: 'text-info' }[tone];
  return (
    <span className={`inline-flex ${color}`} aria-label={text}>
      {[...s].map((c, i) => (
        <span key={`${i}-${c}-${s}`} className="flap text-[11px]" aria-hidden><span style={{ animationDelay: `${i * 28}ms` }}>{c === ' ' ? '\u00a0' : c}</span></span>
      ))}
    </span>
  );
}

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'stop' | 'sign' | 'go' | 'info' }) {
  const c = tone ? { stop: 'text-stop', sign: 'text-sign', go: 'text-go', info: 'text-info' }[tone] : 'text-chalk';
  return (
    <div className="panel px-3 py-2.5 min-w-0">
      <div className="label truncate">{label}</div>
      <div className={`disp text-[28px] mt-1 ${c} truncate`}>{value}</div>
      {sub && <div className="text-[11px] text-chalk-dim mt-1 truncate">{sub}</div>}
    </div>
  );
}

export function Sec({ no, title, right, children, className = '' }: { no?: string; title: string; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`panel flex flex-col ${className}`}>
      <header className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 min-h-9 py-1.5 border-b border-line shrink-0">
        {no && <span className="num text-[10px] px-1 bg-sign text-ink font-bold">{no}</span>}
        <h2 className="font-extrabold uppercase tracking-wider text-[12px]">{title}</h2>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5">{right}</div>
      </header>
      <div className="flex-1 min-h-0">{children}</div>
    </section>
  );
}

export function Meter({ value, max = 100, tone }: { value: number; max?: number; tone?: string }) {
  const p = Math.max(0, Math.min(1, value / max));
  const c = tone ?? (value >= 60 ? 'var(--color-stop)' : value >= 40 ? 'var(--color-sign)' : 'var(--color-go)');
  return <div className="h-1.5 bg-ink-3 w-full"><div className="h-full" style={{ width: `${p * 100}%`, background: c }} /></div>;
}


export function ModeIcon({ mode, size = 13 }: { mode: Mode; size?: number }) {
  const I = { ocean: Ship, air: Plane, road: Truck, rail: TrainFront }[mode];
  return <I size={size} strokeWidth={2} />;
}
export function KindIcon({ kind, size = 13 }: { kind: NodeKind; size?: number }) {
  const I = { supplier: Cpu, factory: Factory, port: Anchor, warehouse: Warehouse, customer: Store }[kind];
  return <I size={size} strokeWidth={2} />;
}


/** Inline markdown: **bold**, *italic*, [text](url) and "- " bullets. */
export function Md({ text }: { text: string }) {
  const inline = (s: string, k: number) => {
    const parts = s.split(/(\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g);
    return parts.map((p, i) => {
      if (p.startsWith('**')) return <b key={`${k}-${i}`} className="text-chalk">{p.slice(2, -2)}</b>;
      if (p.startsWith('*') && p.length > 2) return <i key={`${k}-${i}`}>{p.slice(1, -1)}</i>;
      const m = p.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (m) return <a key={`${k}-${i}`} href={m[2]} target="_blank" rel="noreferrer" className="underline decoration-sign underline-offset-2">{m[1]}</a>;
      return p;
    });
  };
  return (
    <div className="space-y-1">
      {text.split('\n').filter((l) => l.trim()).map((l, i) =>
        /^\s*[-*] /.test(l)
          ? <div key={i} className="flex gap-2"><span className="text-sign mt-[1px]">▸</span><span>{inline(l.replace(/^\s*[-*] /, ''), i)}</span></div>
          : /^#+ /.test(l) ? <div key={i} className="font-extrabold uppercase tracking-wide text-chalk mt-2">{inline(l.replace(/^#+ /, ''), i)}</div>
          : <p key={i}>{inline(l, i)}</p>)}
    </div>
  );
}
