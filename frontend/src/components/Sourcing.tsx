import { useMemo, useState } from 'react';
import { Sparkles, LoaderCircle } from 'lucide-react';
import type { Twin } from '../lib/types';
import type { RiskParts } from '../lib/risk';
import { concentration } from '../lib/risk';
import type { NodeResilience } from '../lib/resilience';
import { ALT_RAMP } from '../lib/sim';
import { backendNegotiate } from '../lib/api';
import { Sec, Meter } from './ui';
import { toneOf, colorOf, money, int } from '../lib/format';

interface Brief { source: string; leverage: string[]; tactics: string[]; clauses: string[]; weeks?: number }

export default function Sourcing({ twin, risk, res, online }: { twin: Twin; risk: Map<string, RiskParts>; res: NodeResilience[]; online: boolean }) {
  const [sku, setSku] = useState(twin.products[0]?.sku ?? '');
  const p = twin.products.find((x) => x.sku === sku) ?? twin.products[0];
  const conc = useMemo(() => concentration(twin), [twin]);

  const rows = useMemo(() => {
    if (!p) return [];
    const inc = p.costShares.map((c) => twin.nodes.find((n) => n.id === c.node)).filter((n) => n && n.kind === 'supplier') as Twin['nodes'];
    const alts = twin.nodes.filter((n) => n.alternateFor?.includes(p.sku));
    return [...inc.map((n) => ({ n, role: 'Incumbent' as const })), ...alts.map((n) => ({ n, role: 'Alternate' as const }))].map(({ n, role }) => ({
      n, role, r: risk.get(n.id)?.total ?? 0, geo: risk.get(n.id)?.geo ?? 0, ci: n.costIndex ?? 1,
      share: p.costShares.find((c) => c.node === n.id)?.share ?? p.costShares.find((c) => twin.nodes.find((x) => x.id === c.node)?.kind === 'supplier')?.share ?? 0,
    }));
  }, [p, twin, risk]);
  const inc = rows.filter((r) => r.role === 'Incumbent');
  const alts = rows.filter((r) => r.role === 'Alternate');
  const [pair, setPair] = useState<{ a: string; b: string }>({ a: '', b: '' });
  const a = inc.find((x) => x.n.id === pair.a) ?? inc[0];
  const b = alts.find((x) => x.n.id === pair.b) ?? alts[0];
  const [brief, setBrief] = useState<Brief | null>(null);
  const [busy, setBusy] = useState(false);

  const local = (): Brief => {
    if (!a || !b || !p) return { source: 'local', leverage: [], tactics: [], clauses: [] };
    const units = twin.flows.filter((f) => f.sku === p.sku).reduce((s, f) => s + f.demand, 0);
    const spendDay = units * p.cost * a.share;
    const ra = res.find((x) => x.id === a.n.id);
    const prem = (b.ci - 1) * spendDay * 365;
    return {
      source: 'local analyst (twin numbers)',
      leverage: [
        `${b.n.name} (${b.n.country}) is pre-qualified at cost index ${b.ci.toFixed(2)}: a credible walk-away for ${money(spendDay * 365)}/yr of spend.`,
        `Composite risk ${a.r.toFixed(0)} at ${a.n.name} vs ${b.r.toFixed(0)} at ${b.n.name}${a.geo > b.geo ? `; geopolitical gap of ${(a.geo - b.geo).toFixed(0)} points` : ''}.`,
        ra && Number.isFinite(ra.tts) ? `If ${a.n.name} stops, customers stay served ${ra.tts.toFixed(0)} days but recovery takes ${ra.ttr}: ${ra.lostRevenue ? `${money(ra.lostRevenue)} revenue at risk` : 'covered today'}.` : `${a.n.name} carries ${int(units)} ${p.name}/day.`,
      ],
      tactics: [
        `Split the award ${b.ci < 1.1 ? '70/30' : '80/20'}: a full switch costs ~${money(prem)}/yr at the alternate's price, a 30% share about ${money(prem * 0.3)}.`,
        `Ask ${a.n.name} for ${Math.max(14, Math.round((ra?.gap ?? 14) + 7))} days of consigned buffer stock near assembly to close the TTS gap.`,
        `Index the ${p.materials[0]?.name ?? 'material'} share of price (${Math.round((p.materials[0]?.share ?? 0) * 100)}% of unit cost) to a published benchmark, both ways.`,
      ],
      clauses: [
        'Business-continuity plan with a contractual recovery-time objective shorter than our time to survive',
        'Force-majeure carve-out: blockade or export controls trigger capacity release to the alternate, not suspension',
        'Allocation priority in shortage; quarterly capacity reservation review',
        'Audit right on sub-tier sources (tier-2 fabs, mines, refiners)',
      ],
      weeks: Math.round(ALT_RAMP / 7),
    };
  };

  const generate = async () => {
    if (!a || !b || !p) return;
    setBusy(true);
    if (online) {
      try {
        const r = await backendNegotiate(a.n.name, b.n.name, p.name);
        if (r.leverage_points?.length) { setBrief({ source: 'backend LLM agent', leverage: r.leverage_points, tactics: r.negotiation_tactics ?? [], clauses: r.contract_clauses_recommended ?? [], weeks: r.estimated_transition_time_weeks }); setBusy(false); return; }
      } catch { /* fall through to local */ }
    }
    setBrief(local()); setBusy(false);
  };

  const xs = rows.map((r) => r.ci), lo = Math.min(0.98, ...xs) - 0.02, hi = Math.max(1.15, ...xs) + 0.02;
  const X = (v: number) => 40 + ((v - lo) / (hi - lo)) * 340, Y = (v: number) => 170 - (v / 100) * 150;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-3 min-h-0">
      <div className="flex flex-col gap-3 min-h-0">
        <Sec no="P1" title="Sources by SKU" right={<div className="seg">{twin.products.map((x) => <button key={x.sku} data-on={x.sku === p?.sku} onClick={() => { setSku(x.sku); setBrief(null); setPair({ a: '', b: '' }); }}>{x.sku}</button>)}</div>}>
          <table className="tbl">
            <thead><tr><th>Supplier</th><th>Role</th><th className="hidden sm:table-cell">Country</th><th className="w-28">Risk</th><th className="text-right">Cost idx</th><th className="text-right">TTR</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.n.id}>
                  <td className="font-bold">{r.n.name}</td>
                  <td><span className="chip !cursor-default" style={r.role === 'Incumbent' ? { borderColor: 'var(--color-sign)', color: 'var(--color-sign)' } : undefined}>{r.role}</span></td>
                  <td className="hidden sm:table-cell text-chalk-dim">{r.n.country}</td>
                  <td><div className="flex items-center gap-2"><Meter value={r.r} /><span className={`num ${toneOf(r.r)}`}>{r.r.toFixed(0)}</span></div></td>
                  <td className="text-right num">{r.ci.toFixed(2)}</td>
                  <td className="text-right num">{r.n.ttr} d</td>
                </tr>
              ))}
              {!alts.length && <tr><td colSpan={6} className="text-mute text-[12px]">No qualified alternate for {p?.name}. Single-sourced: add one in the Twin editor.</td></tr>}
            </tbody>
          </table>
        </Sec>
        <Sec no="P2" title="Risk vs cost">
          <svg viewBox="0 0 400 200" className="w-full max-h-[260px] block">
            <rect x={X(lo)} y={Y(100)} width={X(1) - X(lo)} height={Y(50) - Y(100)} fill="var(--color-stop)" opacity={0.05} />
            <rect x={X(1)} y={Y(50)} width={X(hi) - X(1)} height={Y(0) - Y(50)} fill="var(--color-go)" opacity={0.05} />
            <line x1={40} x2={380} y1={Y(50)} y2={Y(50)} stroke="var(--color-line-2)" strokeDasharray="3 3" />
            <line x1={X(1)} x2={X(1)} y1={20} y2={170} stroke="var(--color-line-2)" strokeDasharray="3 3" />
            <text x={42} y={14} fontSize={8} fill="var(--color-mute)" fontFamily="var(--font-mono)">RISK ↑</text>
            <text x={378} y={188} textAnchor="end" fontSize={8} fill="var(--color-mute)" fontFamily="var(--font-mono)">COST INDEX →</text>
            {[0, 50, 100].map((v) => <text key={v} x={34} y={Y(v) + 3} textAnchor="end" fontSize={8} fill="var(--color-mute)" fontFamily="var(--font-mono)">{v}</text>)}
            {rows.map((r) => (
              <g key={r.n.id} transform={`translate(${X(r.ci)},${Y(r.r)})`}>
                {r.role === 'Incumbent' ? <rect x={-5} y={-5} width={10} height={10} fill={colorOf(r.r)} /> : <circle r={5.5} fill="none" stroke={colorOf(r.r)} strokeWidth={2} />}
                <text x={9} y={3.5} fontSize={9.5} fontWeight={700} fill="var(--color-chalk)">{r.n.name}</text>
              </g>
            ))}
          </svg>
          <div className="text-[10px] text-mute px-3 pb-2">■ incumbent · ○ qualified alternate. Bottom-right is safer but dearer; cost index is price relative to the incumbent (1.00).</div>
        </Sec>
      </div>
      <div className="flex flex-col gap-3 min-h-0">
        <Sec no="P3" title="Country concentration" right={<span className={`num text-[12px] ${conc.hhi > 2500 ? 'text-stop' : conc.hhi > 1500 ? 'text-sign' : 'text-go'}`}>HHI {conc.hhi.toLocaleString()}</span>}>
          <div className="p-3 space-y-1.5">
            {conc.shares.map((s) => (
              <div key={s.country} className="grid grid-cols-[96px_1fr_40px] items-center gap-2 text-[12px]">
                <span className="truncate">{s.country}</span><div className="h-3 bg-ink-3"><div className="h-full bg-sign" style={{ width: `${s.share * 100}%` }} /></div><span className="num text-right">{(s.share * 100).toFixed(0)}%</span>
              </div>
            ))}
            <div className="text-[10px] text-mute pt-1">Share of daily supplier spend ({money(conc.spendPerDay)}) by country. HHI &gt; 2,500 is highly concentrated (US DoJ threshold).</div>
          </div>
        </Sec>
        <Sec no="P4" title="Negotiation brief" right={<span className="label">{online ? 'backend LLM if available' : 'local analyst'}</span>}>
          <div className="p-3 space-y-3">
            {inc.length && alts.length ? (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <label><div className="label mb-1">From incumbent</div><select className="field" value={a?.n.id} onChange={(e) => setPair({ ...pair, a: e.target.value })}>{inc.map((x) => <option key={x.n.id} value={x.n.id}>{x.n.name}</option>)}</select></label>
                  <label><div className="label mb-1">Toward alternate</div><select className="field" value={b?.n.id} onChange={(e) => setPair({ ...pair, b: e.target.value })}>{alts.map((x) => <option key={x.n.id} value={x.n.id}>{x.n.name}</option>)}</select></label>
                </div>
                <button className="btn btn-sign w-full justify-center" onClick={generate} disabled={busy}>{busy ? <LoaderCircle size={14} className="animate-spin" /> : <Sparkles size={14} />} Draft brief for {p?.name}</button>
              </>
            ) : <div className="text-[12px] text-mute">Needs an incumbent and a qualified alternate for this SKU.</div>}
            {brief && (
              <div className="space-y-3 text-[12px] animate-rise">
                {([['Leverage', brief.leverage], ['Tactics', brief.tactics], ['Contract clauses', brief.clauses]] as const).map(([k, v]) => v.length > 0 && (
                  <div key={k}><div className="label mb-1">{k}</div><ul className="space-y-1">{v.map((x) => <li key={x} className="flex gap-2"><span className="text-sign">▸</span><span>{x}</span></li>)}</ul></div>
                ))}
                <div className="text-[10px] text-mute">Source: {brief.source}{brief.weeks ? ` · transition ~${brief.weeks} weeks` : ''}</div>
              </div>
            )}
          </div>
        </Sec>
      </div>
    </div>
  );
}
