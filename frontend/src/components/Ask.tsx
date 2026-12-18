import { useEffect, useRef, useState } from 'react';
import { CornerDownLeft, FlaskConical, LoaderCircle, Bot, User } from 'lucide-react';
import type { Scenario } from '../lib/types';
import { ask, type Ctx } from '../lib/analyst';
import { backendChat } from '../lib/api';
import { Md } from './ui';

interface Msg { role: 'user' | 'bot'; text: string; source?: string; scenario?: Scenario }
const SUGGEST = ['Overview', 'What if the Red Sea closes for 90 days?', 'TSMC down 6 weeks', 'Weakest link?', 'Riskiest nodes', 'Lithium +50%', 'Weather and hazards', 'Days of cover', 'Lead times', 'Supplier concentration'];

export default function Ask({ ctx, online, onScenario }: { ctx: Ctx; online: boolean; onScenario: (s: Scenario) => void }) {
  const [msgs, setMsgs] = useState<Msg[]>(() => [{ role: 'bot', text: ask('overview', ctx).text, source: 'local analyst' }]);
  const [q, setQ] = useState('');
  const [useLlm, setUseLlm] = useState(false);
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [msgs, busy]);

  const send = async (text: string) => {
    const t = text.trim(); if (!t || busy) return;
    setQ('');
    const local = ask(t, ctx);
    setMsgs((m) => [...m, { role: 'user', text: t }, { role: 'bot', text: local.text, source: 'local analyst', scenario: local.scenario }]);
    if (useLlm && online) {
      setBusy(true);
      try {
        const r = await backendChat(`Context from the SupplyTwin digital twin (computed, trust these numbers):\n${local.text}\n\nQuestion: ${t}`);
        if (r.response) setMsgs((m) => [...m, { role: 'bot', text: r.response, source: `backend agent${r.category ? ` · ${r.category}` : ''}` }]);
      } catch (e) {
        setMsgs((m) => [...m, { role: 'bot', text: `Backend did not answer (${(e as Error).message}). The local answer above stands.`, source: 'backend' }]);
      } finally { setBusy(false); }
    }
  };

  return (
    <div className="panel flex flex-col h-full min-h-[480px]">
      <header className="flex items-center gap-2 px-3 h-9 border-b border-line">
        <span className="num text-[10px] px-1 bg-sign text-ink font-bold">Q</span>
        <h2 className="font-extrabold uppercase tracking-wider text-[12px]">Ask the twin</h2>
        <label className={`ml-auto flex items-center gap-1.5 text-[11px] ${online ? 'text-chalk-dim cursor-pointer' : 'text-mute'}`} title={online ? 'Also send to the FastAPI multi-agent backend' : 'Backend offline: answers come from the in-browser analyst'}>
          <input type="checkbox" disabled={!online} checked={useLlm && online} onChange={(e) => setUseLlm(e.target.checked)} className="accent-[var(--color-sign)]" /> Backend LLM {online ? '' : '(offline)'}
        </label>
      </header>
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {msgs.map((m, i) => (
          <div key={i} className={`flex gap-2.5 animate-rise ${m.role === 'user' ? 'justify-end' : ''}`}>
            {m.role === 'bot' && <div className="w-6 h-6 shrink-0 grid place-items-center bg-sign text-ink"><Bot size={13} /></div>}
            <div className={`max-w-[760px] text-[13px] leading-relaxed ${m.role === 'user' ? 'bg-chalk text-ink px-3 py-2 font-semibold' : 'border-l-2 border-line-2 pl-3 text-chalk-dim'}`}>
              {m.role === 'user' ? m.text : <Md text={m.text} />}
              {m.scenario && <button className="btn btn-sign mt-2 !py-1" onClick={() => onScenario(m.scenario!)}><FlaskConical size={12} /> Open in stress test</button>}
              {m.source && <div className="label mt-1.5 !text-[9px]">{m.source}</div>}
            </div>
            {m.role === 'user' && <div className="w-6 h-6 shrink-0 grid place-items-center border border-line-2 text-chalk-dim"><User size={13} /></div>}
          </div>
        ))}
        {busy && <div className="flex items-center gap-2 text-[12px] text-mute"><LoaderCircle size={13} className="animate-spin" /> asking the backend agents…</div>}
        <div ref={end} />
      </div>
      <div className="border-t border-line p-2.5 space-y-2">
        <div className="flex flex-wrap gap-1.5">{SUGGEST.map((s) => <button key={s} className="chip" onClick={() => send(s)}>{s}</button>)}</div>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); send(q); }}>
          <input className="field" value={q} onChange={(e) => setQ(e.target.value)} placeholder='e.g. "What if Port of Shanghai is down 3 weeks?"' aria-label="Question" />
          <button className="btn btn-sign" type="submit" disabled={!q.trim() || busy}><CornerDownLeft size={14} /></button>
        </form>
      </div>
    </div>
  );
}
