import type { BoardRow, LaneStatus } from '../lib/board';
import { Flap, ModeIcon } from './ui';

const TONE: Record<LaneStatus, 'go' | 'sign' | 'info' | 'stop'> = { 'ON TIME': 'go', WATCH: 'sign', WEATHER: 'info', REROUTED: 'sign', BLOCKED: 'stop' };

export default function Departures({ rows, onPick }: { rows: BoardRow[]; onPick?: (laneId: string) => void }) {
  return (
    <div className="overflow-auto h-full">
      <table className="tbl">
        <thead className="sticky top-0 bg-ink-2 z-10">
          <tr><th>From</th><th>To</th><th className="hidden sm:table-cell">Mode</th><th className="hidden md:table-cell">Via</th><th className="text-right">Transit</th><th>Status</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className={onPick ? 'cursor-pointer' : ''} onClick={() => onPick?.(r.id)}>
              <td className="whitespace-nowrap">
                <span className="inline-flex gap-[3px] mr-2 align-middle">{r.colors.map((c) => <span key={c} className="w-1.5 h-3.5 inline-block" style={{ background: c }} />)}</span>
                <span className="num text-sign font-bold mr-1.5">{r.from.slice(0, 3)}</span><span className="text-chalk-dim">{r.from.slice(4)}</span>
              </td>
              <td className="whitespace-nowrap"><span className="num text-sign font-bold mr-1.5">{r.to.slice(0, 3)}</span><span className="text-chalk-dim">{r.to.slice(4)}</span></td>
              <td className="hidden sm:table-cell text-chalk-dim"><ModeIcon mode={r.mode} /></td>
              <td className="hidden md:table-cell num text-[11px] text-chalk-dim whitespace-nowrap">{r.via}</td>
              <td className="text-right num whitespace-nowrap">{r.transit.toFixed(1)} d{r.delta > 0.05 && <span className="text-sign ml-1">+{r.delta.toFixed(1)}</span>}</td>
              <td className="whitespace-nowrap" title={r.why}><Flap text={r.status} len={8} tone={TONE[r.status]} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
