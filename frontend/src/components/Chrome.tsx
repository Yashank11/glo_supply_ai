import { useEffect, useMemo, useRef, useState } from 'react';
import { Command, Printer, Info, X, Mail, ExternalLink } from 'lucide-react';

// lucide v1 dropped brand marks; these are the Simple Icons paths (CC0).
const Github = ({ size = 12 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M12 .3a12 12 0 0 0-3.8 23.38c.6.12.83-.26.83-.57L9 21.07c-3.34.72-4.04-1.61-4.04-1.61-.55-1.39-1.34-1.76-1.34-1.76-1.08-.74.09-.73.09-.73 1.2.09 1.84 1.24 1.84 1.24 1.07 1.83 2.8 1.3 3.49 1 .1-.78.42-1.31.76-1.61-2.67-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.14-.3-.54-1.52.1-3.18 0 0 1-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.28-1.55 3.29-1.23 3.29-1.23.64 1.66.24 2.88.12 3.18a4.65 4.65 0 0 1 1.23 3.22c0 4.61-2.8 5.63-5.48 5.92.42.36.81 1.1.81 2.22l-.01 3.29c0 .31.2.69.82.57A12 12 0 0 0 12 .3" /></svg>
);
const Linkedin = ({ size = 12 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13zM7.12 20.45H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z" /></svg>
);
import { CREATOR, PROJECT } from '../config/creator';
import { VIEWS, type View } from '../lib/views';
import type { Feed, FeedKey } from './Signals';


export function Logo({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" fill="var(--color-sign)" />
      <path d="M7 11h13l-3.5-3.5M25 21H12l3.5 3.5" fill="none" stroke="var(--color-ink)" strokeWidth="3" strokeLinecap="square" />
    </svg>
  );
}

function Clock() {
  const [t, setT] = useState(() => new Date());
  useEffect(() => { const i = setInterval(() => setT(new Date()), 1000); return () => clearInterval(i); }, []);
  return <span className="num text-[12px] text-chalk tabular-nums">{t.toISOString().slice(11, 19)}<span className="text-mute ml-1">UTC</span></span>;
}

const FEED_LABEL: Record<FeedKey, string> = { hazards: 'HAZ', weather: 'WX', news: 'NEWS', fx: 'FX', backend: 'API' };
export function TopBar({ view, setView, feeds, onPalette, onBrief, onAbout }: {
  view: View; setView: (v: View) => void; feeds: Record<FeedKey, Feed>; onPalette: () => void; onBrief: () => void; onAbout: () => void;
}) {
  return (
    <header className="shrink-0 border-b border-line bg-ink">
      <div className="flex items-center gap-3 px-3 h-12">
        <button className="flex items-center gap-2.5" onClick={() => setView('network')} aria-label="SupplyTwin home">
          <Logo />
          <div className="text-left leading-none">
            <div className="disp text-[22px] tracking-wide">Supply<span className="text-sign">Twin</span></div>
            <div className="label !text-[8.5px] mt-0.5 hidden sm:block">supply-chain digital twin</div>
          </div>
        </button>
        <div className="ml-auto flex items-center gap-3">
          <div className="hidden md:flex items-center gap-2.5">
            {(Object.keys(FEED_LABEL) as FeedKey[]).map((k) => {
              const s = feeds[k].state;
              const c = s === 'ok' ? 'var(--color-go)' : s === 'error' ? 'var(--color-stop)' : s === 'loading' ? 'var(--color-sign)' : 'var(--color-line-2)';
              return <span key={k} className="flex items-center gap-1 num text-[10px] text-chalk-dim" title={`${k}: ${s}${feeds[k].note ? ` · ${feeds[k].note}` : ''}`}><span className={`w-1.5 h-1.5 ${s === 'loading' ? 'animate-pulse' : ''}`} style={{ background: c }} />{FEED_LABEL[k]}</span>;
            })}
          </div>
          <Clock />
          <button className="btn !py-1 hidden sm:inline-flex" onClick={onPalette} title="Command palette (Ctrl K)"><Command size={12} /><span className="num text-[10px]">K</span></button>
          <button className="btn !py-1" onClick={onBrief} title="Executive brief (printable)"><Printer size={12} /><span className="hidden sm:inline">Brief</span></button>
          <button className="btn btn-ghost !p-1.5" onClick={onAbout} aria-label="About"><Info size={14} /></button>
        </div>
      </div>
      <nav className="flex overflow-x-auto px-1 border-t border-line" aria-label="Views">
        {VIEWS.map((v, i) => (
          <button key={v.id} className="gate" data-on={view === v.id} onClick={() => setView(v.id)} aria-current={view === v.id ? 'page' : undefined}>
            <span className="no">{String(i + 1).padStart(2, '0')}</span>{v.label}
          </button>
        ))}
      </nav>
    </header>
  );
}

export interface Cmd { id: string; label: string; group: string; run: () => void; hint?: string }
export function Palette({ cmds, onClose }: { cmds: Cmd[]; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [i, setI] = useState(0);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  const list = useMemo(() => {
    const t = q.toLowerCase().trim();
    return (t ? cmds.filter((c) => `${c.group} ${c.label}`.toLowerCase().includes(t)) : cmds).slice(0, 40);
  }, [q, cmds]);
  const go = (c?: Cmd) => { if (c) { c.run(); onClose(); } };
  return (
    <div className="fixed inset-0 z-50 bg-black/60 grid place-items-start justify-center pt-[12vh] px-3" onClick={onClose}>
      <div className="panel w-full max-w-[560px] shadow-2xl animate-rise" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 px-3 border-b border-line">
          <Command size={14} className="text-sign" />
          <input ref={ref} className="flex-1 bg-transparent py-3 outline-none text-[14px]" placeholder="Jump to a view, run a preset, find a node…" value={q}
            onChange={(e) => { setQ(e.target.value); setI(0); }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setI((x) => Math.min(list.length - 1, x + 1)); }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setI((x) => Math.max(0, x - 1)); }
              else if (e.key === 'Enter') go(list[i]);
              else if (e.key === 'Escape') onClose();
            }} aria-label="Command" />
          <span className="label">esc</span>
        </div>
        <div className="max-h-[50vh] overflow-y-auto py-1">
          {list.map((c, k) => (
            <button key={c.id} onMouseEnter={() => setI(k)} onClick={() => go(c)} className={`w-full flex items-center gap-3 px-3 py-2 text-left text-[13px] ${k === i ? 'bg-sign text-ink' : ''}`}>
              <span className={`label !text-[9px] w-20 shrink-0 ${k === i ? '!text-ink' : ''}`}>{c.group}</span><span className="truncate">{c.label}</span>
              {c.hint && <span className={`ml-auto num text-[10px] ${k === i ? '' : 'text-mute'}`}>{c.hint}</span>}
            </button>
          ))}
          {!list.length && <div className="px-3 py-4 text-[12px] text-mute">No match.</div>}
        </div>
      </div>
    </div>
  );
}

export function CreatorLinks({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-3 ${className}`}>
      <a href={CREATOR.github} target="_blank" rel="noreferrer" className="hover:text-sign inline-flex items-center gap-1"><Github size={12} />GitHub</a>
      <a href={CREATOR.linkedin} target="_blank" rel="noreferrer" className="hover:text-sign inline-flex items-center gap-1"><Linkedin size={12} />LinkedIn</a>
      <a href={`mailto:${CREATOR.email}`} className="hover:text-sign inline-flex items-center gap-1"><Mail size={12} />{CREATOR.email}</a>
    </span>
  );
}

export function Footer({ onAbout }: { onAbout: () => void }) {
  return (
    <footer className="shrink-0 border-t border-line bg-ink px-3 py-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-chalk-dim">
      <span>Built by <button onClick={onAbout} className="text-chalk font-bold hover:text-sign">{CREATOR.name}</button></span>
      <CreatorLinks />
      <a href={CREATOR.repo} target="_blank" rel="noreferrer" className="hover:text-sign inline-flex items-center gap-1"><ExternalLink size={11} />Source</a>
      <span className="ml-auto hidden lg:inline text-mute">Data: USGS · GDACS · Open-Meteo · GDELT · World Bank WGI &amp; LPI · open.er-api · Natural Earth</span>
    </footer>
  );
}

export function About({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/70 grid place-items-center p-3" onClick={onClose}>
      <div className="panel w-full max-w-[720px] max-h-[88vh] overflow-y-auto animate-rise" onClick={(e) => e.stopPropagation()}>
        <div className="hatch h-2" />
        <div className="p-5 space-y-5">
          <div className="flex items-start gap-3">
            <Logo size={40} />
            <div className="flex-1">
              <div className="disp text-[34px]">Supply<span className="text-sign">Twin</span></div>
              <p className="text-[13px] text-chalk-dim mt-1 leading-relaxed">{PROJECT.thesis}</p>
            </div>
            <button className="btn btn-ghost !p-1" onClick={onClose} aria-label="Close"><X size={16} /></button>
          </div>
          <div className="grid sm:grid-cols-2 gap-4 text-[12.5px] leading-relaxed">
            {[
              ['Sea-lane routing', 'Ocean lanes are routed with Dijkstra over ~55 open-water waypoints. Close a chokepoint and ships take the next real route: the Cape, Sunda, Suez instead of Panama.'],
              ['Time-phased stress test', 'Daily batches flow through the twin. Longer routes open a supply gap and a later overlap; outages bite once buffers run dry, then recover at a surge rate.'],
              ['Time to survive vs recover', 'For every node: how long customers stay served if it stops, against how long it takes to come back. Gaps are priced in revenue.'],
              ['Live signals', 'USGS quakes and GDACS alerts scored by distance; Open-Meteo wind, rain and waves; GDELT headlines you can turn into scenarios.'],
            ].map(([h, t]) => <div key={h}><div className="font-extrabold uppercase tracking-wide text-sign text-[12px]">{h}</div><p className="text-chalk-dim mt-1">{t}</p></div>)}
          </div>
          <div>
            <div className="label mb-1.5">Stack</div>
            <div className="flex flex-wrap gap-1.5">{PROJECT.stack.map((s) => <span key={s} className="chip !cursor-default">{s}</span>)}</div>
          </div>
          <div className="border border-line-2 p-4 flex items-center gap-4">
            <div className="w-12 h-12 bg-sign text-ink grid place-items-center disp text-[22px] shrink-0">{CREATOR.initials}</div>
            <div className="min-w-0">
              <div className="label">Designed &amp; built by</div>
              <div className="font-extrabold text-[16px]">{CREATOR.name}</div>
              <div className="text-[12px] text-chalk-dim">{CREATOR.focus}</div>
              <div className="text-[12px] text-chalk-dim mt-1.5 flex flex-wrap gap-x-3"><CreatorLinks /><a href={CREATOR.repo} target="_blank" rel="noreferrer" className="hover:text-sign inline-flex items-center gap-1"><ExternalLink size={11} />Repository</a></div>
            </div>
          </div>
          <div className="text-[10.5px] text-mute leading-relaxed">
            Country risk uses the World Bank Worldwide Governance Indicators (Political Stability) and the Logistics Performance Index, bundled at build time. Hazard, weather, news and FX are fetched live from public APIs and cached for 15 minutes in your browser. Your twin and saved scenarios stay in this browser's local storage.
          </div>
        </div>
      </div>
    </div>
  );
}
