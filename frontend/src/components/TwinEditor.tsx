import { useState } from 'react';
import { Download, Upload, RotateCcw, Plus, Trash2, Check, TriangleAlert } from 'lucide-react';
import type { Twin, TwinNode, NodeKind, Params } from '../lib/types';
import { validateTwin } from '../lib/twin';
import { WAYPOINTS } from '../lib/geo';
import { TEMPLATE } from '../lib/template';
import { Sec, KindIcon } from './ui';

type Tab = 'nodes' | 'flows' | 'products' | 'settings' | 'json';
const KINDS: NodeKind[] = ['supplier', 'factory', 'port', 'warehouse', 'customer'];

export default function TwinEditor({ twin, setTwin }: { twin: Twin; setTwin: (t: Twin) => void }) {
  const [tab, setTab] = useState<Tab>('nodes');
  const [json, setJson] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const usedIds = new Set(twin.flows.flatMap((f) => f.path));
  const setNode = (id: string, patch: Partial<TwinNode>) => setTwin({ ...twin, nodes: twin.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)) });
  const setParam = <K extends keyof Params>(k: K, v: Params[K]) => setTwin({ ...twin, params: { ...twin.params, [k]: v } });

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(twin, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'supplytwin.json'; a.click(); URL.revokeObjectURL(a.href);
  };
  const importJson = (text: string) => {
    try {
      const t = JSON.parse(text);
      const err = validateTwin(t);
      if (err) { setMsg({ ok: false, text: err }); return; }
      setTwin({ ...structuredClone(TEMPLATE), ...t, params: { ...TEMPLATE.params, ...t.params }, overlays: t.overlays ?? {} });
      setMsg({ ok: true, text: `Loaded ${t.nodes.length} nodes, ${t.flows.length} flows.` });
    } catch (e) { setMsg({ ok: false, text: `Not valid JSON: ${(e as Error).message}` }); }
  };

  const tabs: [Tab, string][] = [['nodes', `Nodes ${twin.nodes.length}`], ['flows', `Flows ${twin.flows.length}`], ['products', `Products ${twin.products.length}`], ['settings', 'Settings'], ['json', 'Import / export']];
  return (
    <Sec no="T" title={twin.name} className="h-full min-h-0"
      right={<>
        <button className="btn !py-1" onClick={exportJson}><Download size={12} /> Export</button>
        <button className="btn !py-1" onClick={() => { if (confirm('Reset the twin to the template? Your edits will be lost.')) { setTwin(structuredClone(TEMPLATE)); setMsg({ ok: true, text: 'Reset to template.' }); } }}><RotateCcw size={12} /> Reset</button>
      </>}>
      <div className="flex flex-col h-full min-h-0">
        <div className="flex gap-0 border-b border-line px-2 overflow-x-auto shrink-0">
          {tabs.map(([k, l]) => <button key={k} className="gate !py-2 !text-[11px]" data-on={tab === k} onClick={() => setTab(k)}>{l}</button>)}
        </div>
        {msg && <div className={`mx-3 mt-2 text-[12px] flex items-center gap-2 ${msg.ok ? 'text-go' : 'text-stop'}`}>{msg.ok ? <Check size={13} /> : <TriangleAlert size={13} />}{msg.text}</div>}
        <div className="flex-1 min-h-0 overflow-auto">
          {tab === 'nodes' && (
            <>
              <table className="tbl">
                <thead className="sticky top-0 bg-ink-2"><tr><th>Name</th><th>Kind</th><th>City</th><th>ISO3</th><th className="text-right">Lat</th><th className="text-right">Lon</th><th>Cur.</th><th className="text-right">TTR d</th><th className="text-right">Buffer d</th><th>Sea node</th><th /></tr></thead>
                <tbody>
                  {twin.nodes.map((n) => (
                    <tr key={n.id}>
                      <td><div className="flex items-center gap-1.5"><span className="text-mute"><KindIcon kind={n.kind} size={12} /></span><input className="field !py-1 !text-[12px] min-w-[150px]" value={n.name} onChange={(e) => setNode(n.id, { name: e.target.value })} /></div></td>
                      <td><select className="field !py-1 !text-[12px]" value={n.kind} onChange={(e) => setNode(n.id, { kind: e.target.value as NodeKind })}>{KINDS.map((k) => <option key={k}>{k}</option>)}</select></td>
                      <td><input className="field !py-1 !text-[12px] min-w-[90px]" value={n.city} onChange={(e) => setNode(n.id, { city: e.target.value })} /></td>
                      <td><input className="field-num !w-14 !text-left" value={n.iso3} maxLength={3} onChange={(e) => setNode(n.id, { iso3: e.target.value.toUpperCase() })} /></td>
                      <td className="text-right"><input type="number" step="0.01" className="field-num !w-20" value={n.lat} onChange={(e) => setNode(n.id, { lat: +e.target.value })} /></td>
                      <td className="text-right"><input type="number" step="0.01" className="field-num !w-20" value={n.lon} onChange={(e) => setNode(n.id, { lon: +e.target.value })} /></td>
                      <td><input className="field-num !w-14 !text-left" value={n.currency ?? ''} maxLength={3} onChange={(e) => setNode(n.id, { currency: e.target.value.toUpperCase() || undefined })} /></td>
                      <td className="text-right"><input type="number" className="field-num !w-16" value={n.ttr} onChange={(e) => setNode(n.id, { ttr: Math.max(0, +e.target.value) })} /></td>
                      <td className="text-right"><input type="number" className="field-num !w-16" value={n.buffer} onChange={(e) => setNode(n.id, { buffer: Math.max(0, +e.target.value) })} /></td>
                      <td>{n.kind === 'port' ? <select className="field !py-1 !text-[12px]" value={n.sea ?? ''} onChange={(e) => setNode(n.id, { sea: e.target.value || undefined })}><option value="">—</option>{Object.entries(WAYPOINTS).map(([k, w]) => <option key={k} value={k}>{w.name}</option>)}</select> : <span className="text-mute">—</span>}</td>
                      <td>{usedIds.has(n.id) ? <span className="label" title="Used by a flow">in use</span> : <button className="btn btn-ghost !p-1" onClick={() => setTwin({ ...twin, nodes: twin.nodes.filter((x) => x.id !== n.id), lanes: twin.lanes.filter((l) => l.from !== n.id && l.to !== n.id) })} aria-label={`Delete ${n.name}`}><Trash2 size={12} /></button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="p-3 flex gap-2">
                <button className="btn" onClick={() => {
                  const id = `alt_${Math.random().toString(36).slice(2, 6)}`;
                  setTwin({ ...twin, nodes: [...twin.nodes, { id, kind: 'supplier', name: 'New alternate supplier', city: 'Hsinchu', country: 'Taiwan', iso3: 'TWN', lat: 24.8, lon: 120.97, currency: 'USD', ttr: 60, buffer: 10, alternateFor: twin.products.map((p) => p.sku).slice(0, 1), costIndex: 1.1 }] });
                }}><Plus size={12} /> Add alternate supplier</button>
                <div className="text-[11px] text-mute self-center">Nodes on a flow can't be deleted. Alternates appear in Sourcing and in stress-test advice.</div>
              </div>
            </>
          )}
          {tab === 'flows' && (
            <table className="tbl">
              <thead className="sticky top-0 bg-ink-2"><tr><th>SKU</th><th>Path</th><th className="text-right">On hand</th><th className="text-right">Safety</th><th className="text-right">Demand / d</th><th className="text-right">Cover</th></tr></thead>
              <tbody>
                {twin.flows.map((f) => (
                  <tr key={f.id}>
                    <td className="num font-bold" style={{ color: twin.products.find((p) => p.sku === f.sku)?.color }}>{f.sku}</td>
                    <td className="text-[11px] text-chalk-dim">{f.path.map((id) => twin.nodes.find((n) => n.id === id)?.city ?? id).join(' → ')}</td>
                    {(['onHand', 'safety', 'demand'] as const).map((k) => (
                      <td key={k} className="text-right"><input type="number" className="field-num" value={f[k]} onChange={(e) => setTwin({ ...twin, flows: twin.flows.map((x) => (x.id === f.id ? { ...x, [k]: Math.max(0, +e.target.value) } : x)) })} /></td>
                    ))}
                    <td className="text-right num">{f.demand ? (f.onHand / f.demand).toFixed(0) : '∞'} d</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {tab === 'products' && (
            <table className="tbl">
              <thead className="sticky top-0 bg-ink-2"><tr><th>SKU</th><th>Name</th><th className="text-right">Unit cost $</th><th className="text-right">Price $</th><th className="text-right">Air premium $/u</th><th>Materials (share of cost)</th><th>Colour</th></tr></thead>
              <tbody>
                {twin.products.map((p) => {
                  const set = (patch: Partial<typeof p>) => setTwin({ ...twin, products: twin.products.map((x) => (x.sku === p.sku ? { ...x, ...patch } : x)) });
                  return (
                    <tr key={p.sku}>
                      <td className="num font-bold" style={{ color: p.color }}>{p.sku}</td>
                      <td><input className="field !py-1 !text-[12px]" value={p.name} onChange={(e) => set({ name: e.target.value })} /></td>
                      <td className="text-right"><input type="number" className="field-num" value={p.cost} onChange={(e) => set({ cost: Math.max(0, +e.target.value) })} /></td>
                      <td className="text-right"><input type="number" className="field-num" value={p.price} onChange={(e) => set({ price: Math.max(0, +e.target.value) })} /></td>
                      <td className="text-right"><input type="number" className="field-num" value={p.airCost} onChange={(e) => set({ airCost: Math.max(0, +e.target.value) })} /></td>
                      <td className="text-[11px] text-chalk-dim">{p.materials.map((m) => `${m.name} ${Math.round(m.share * 100)}%`).join(', ')}</td>
                      <td><input type="color" value={p.color} onChange={(e) => set({ color: e.target.value })} className="w-8 h-6 bg-transparent border border-line-2" aria-label={`${p.name} colour`} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          {tab === 'settings' && (
            <div className="p-3 grid md:grid-cols-2 gap-6 max-w-4xl">
              <div className="space-y-3">
                <div className="label">Simulation</div>
                {([['speedKn', 'Ship speed', 10, 24, 0.5, 'kn'], ['backorder', 'Customers who wait (backorder)', 0, 1, 0.05, '%'], ['passThrough', 'Cost passed to price', 0, 1, 0.05, '%'], ['recoverySurge', 'Recovery surge above plan', 0.05, 1, 0.05, '%'], ['divertShare', 'Port volume divertible', 0, 1, 0.05, '%']] as const).map(([k, l, mn, mx, st, u]) => (
                  <label key={k} className="block">
                    <div className="flex justify-between text-[12px]"><span>{l}</span><span className="num text-sign">{u === '%' ? `${Math.round((twin.params[k] as number) * 100)}%` : `${twin.params[k]} ${u}`}</span></div>
                    <input type="range" min={mn} max={mx} step={st} value={twin.params[k] as number} onChange={(e) => setParam(k, +e.target.value)} className="w-full accent-[var(--color-sign)]" />
                  </label>
                ))}
              </div>
              <div className="space-y-3">
                <div className="label">Risk weights</div>
                {(['geo', 'logistics', 'hazard', 'weather'] as const).map((k) => (
                  <label key={k} className="block">
                    <div className="flex justify-between text-[12px] capitalize"><span>{k}</span><span className="num text-sign">{twin.params.weights[k].toFixed(2)}</span></div>
                    <input type="range" min={0} max={1} step={0.05} value={twin.params.weights[k]} onChange={(e) => setParam('weights', { ...twin.params.weights, [k]: +e.target.value })} className="w-full accent-[var(--color-sign)]" />
                  </label>
                ))}
                <div className="label pt-2">Analyst overlays (geo points by country)</div>
                {Object.entries(twin.overlays).map(([iso, o]) => (
                  <div key={iso} className="flex items-center gap-2 text-[12px]">
                    <span className="num w-10 text-sign">{iso}</span>
                    <input type="number" className="field-num !w-14" value={o.pts} onChange={(e) => setTwin({ ...twin, overlays: { ...twin.overlays, [iso]: { ...o, pts: +e.target.value } } })} />
                    <span className="text-[11px] text-chalk-dim truncate" title={o.why}>{o.why}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {tab === 'json' && (
            <div className="p-3 space-y-2">
              <div className="text-[12px] text-chalk-dim">Paste a twin (same shape as Export), or load a file. Lanes must connect every step of every flow path.</div>
              <textarea className="field num !text-[11px] h-[340px]" value={json} onChange={(e) => setJson(e.target.value)} placeholder='{ "name": "...", "nodes": [...], "lanes": [...], "products": [...], "flows": [...] }' aria-label="Twin JSON" />
              <div className="flex gap-2">
                <button className="btn btn-sign" onClick={() => importJson(json)} disabled={!json.trim()}><Upload size={12} /> Import</button>
                <button className="btn" onClick={() => setJson(JSON.stringify(twin, null, 2))}>Show current</button>
                <label className="btn cursor-pointer"><Upload size={12} /> From file<input type="file" accept="application/json,.json" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) importJson(await f.text()); }} /></label>
              </div>
            </div>
          )}
        </div>
      </div>
    </Sec>
  );
}
