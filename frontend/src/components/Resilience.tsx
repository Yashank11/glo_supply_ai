import { FlaskConical } from 'lucide-react';
import type { Twin } from '../lib/types';
import type { NodeResilience } from '../lib/resilience';
import { Sec, Stat, KindIcon } from './ui';
import { money } from '../lib/format';
import { TtsBar } from './Inspector';

export default function Resilience({ twin, setTwin, res, onStress, onSelect }: {
  twin: Twin; setTwin: (t: Twin) => void; res: NodeResilience[]; onStress: (id: string) => void; onSelect: (id: string) => void;
}) {
  const rows = res.filter((r) => r.kind !== 'customer');
  const gaps = rows.filter((r) => r.lostRevenue > 0);
  const total = gaps.reduce((a, r) => a + r.lostRevenue, 0);
  const max = Math.max(...rows.map((r) => Math.max(r.ttr, Number.isFinite(r.tts) ? r.tts : 0)), 30) * 1.05;
  const edit = (id: string, k: 'ttr' | 'buffer', v: number) => setTwin({ ...twin, nodes: twin.nodes.map((n) => (n.id === id ? { ...n, [k]: Math.max(0, v) } : n)) });
  const node = (id: string) => twin.nodes.find((n) => n.id === id)!;

  return (
    <div className="flex flex-col gap-3 lg:h-full min-h-0">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        <Stat label="Nodes where TTR > TTS" value={`${gaps.length} / ${rows.length}`} tone={gaps.length ? 'stop' : 'go'} />
        <Stat label="Revenue exposed" value={money(total)} sub="sum of single-node outages" tone={total ? 'stop' : 'go'} />
        <Stat label="Weakest link" value={gaps[0]?.name.split(' ')[0] ?? 'None'} sub={gaps[0] ? `${(gaps[0].ttr - gaps[0].tts).toFixed(0)} d short` : 'all recover in time'} tone={gaps[0] ? 'sign' : 'go'} />
        <Stat label="Best protected" value={[...rows].filter((r) => Number.isFinite(r.tts) && r.kind !== 'warehouse').sort((a, b) => (b.tts - b.ttr) - (a.tts - a.ttr))[0]?.name.split(' ')[0] ?? '—'} sub="largest TTS − TTR margin" />
      </div>
      <Sec no="R" title="Time to survive vs time to recover" className="flex-1 min-h-0"
        right={<span className="label hidden md:inline">green = TTS · white tick = TTR · red hatch = revenue at risk</span>}>
        <div className="overflow-auto h-full">
          <table className="tbl">
            <thead className="sticky top-0 bg-ink-2 z-10">
              <tr><th>Node</th><th className="w-[38%] hidden md:table-cell">Survive vs recover (days)</th><th className="text-right">TTR</th><th className="text-right">Buffer</th><th className="text-right">TTS</th><th className="text-right">At risk</th><th className="hidden xl:table-cell">Limiting flow</th><th /></tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const n = node(r.id);
                return (
                  <tr key={r.id}>
                    <td className="whitespace-nowrap">
                      <button className="flex items-center gap-2 hover:text-sign" onClick={() => onSelect(r.id)}>
                        <span className="text-chalk-dim"><KindIcon kind={n.kind} size={12} /></span>{r.name}
                      </button>
                      {r.divert && <div className="text-[10px] text-mute ml-5">diverts to {r.divert}</div>}
                    </td>
                    <td className="hidden md:table-cell"><TtsBar tts={Number.isFinite(r.tts) ? r.tts : null} ttr={r.ttr} max={max} /></td>
                    <td className="text-right"><input type="number" className="field-num !w-16" value={n.ttr} onChange={(e) => edit(r.id, 'ttr', +e.target.value || 0)} aria-label={`${r.name} time to recover`} /></td>
                    <td className="text-right"><input type="number" className="field-num !w-16" value={n.buffer} onChange={(e) => edit(r.id, 'buffer', +e.target.value || 0)} aria-label={`${r.name} buffer days`} /></td>
                    <td className="text-right num">{Number.isFinite(r.tts) ? r.tts.toFixed(0) : '∞'}</td>
                    <td className={`text-right num ${r.lostRevenue ? 'text-stop font-bold' : 'text-go'}`}>{r.lostRevenue ? money(r.lostRevenue) : 'safe'}</td>
                    <td className="hidden xl:table-cell text-[11px] text-chalk-dim">{r.limiting}</td>
                    <td className="text-right"><button className="btn btn-ghost !p-1" title="Stress-test this outage" onClick={() => onStress(r.id)}><FlaskConical size={13} /></button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="text-[11px] text-mute p-3 leading-relaxed max-w-3xl">
            <b className="text-chalk-dim">TTS</b> (time to survive) is how long customers stay served after a node stops: goods already in transit, downstream buffers,
            tool &amp; spares lag, and DC stock. A port with an alternate keeps {Math.round(twin.params.divertShare * 100)}% moving, which stretches its TTS.
            A DC itself has TTS 0: its stock is locked in while it's down. <b className="text-chalk-dim">TTR</b> is your recovery estimate; edit it here.
            Where TTR exceeds TTS, revenue is lost (net of {Math.round(twin.params.backorder * 100)}% backorders). Method: Simchi-Levi, Schmidt &amp; Wei, HBR 2014.
          </div>
        </div>
      </Sec>
    </div>
  );
}
