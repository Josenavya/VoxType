import { useState, useEffect, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { customersAPI, measurementsAPI, ordersAPI } from '../api';

// ─── Convert float32 PCM → int16 for Deepgram ────────────────
function toInt16(float32) {
  const buf = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    buf[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
  }
  return buf;
}

// ─── Extract number from Deepgram transcript ──────────────────
// Deepgram with numerals:true already converts "forty" → "40"
// This is a safety-net for any edge cases
const NUM_MAP = [
  ['twenty one',21],['twenty two',22],['twenty three',23],['twenty four',24],['twenty five',25],
  ['twenty six',26],['twenty seven',27],['twenty eight',28],['twenty nine',29],
  ['thirty one',31],['thirty two',32],['thirty three',33],['thirty four',34],['thirty five',35],
  ['thirty six',36],['thirty seven',37],['thirty eight',38],['thirty nine',39],
  ['forty one',41],['forty two',42],['forty three',43],['forty four',44],['forty five',45],
  ['forty six',46],['forty seven',47],['forty eight',48],['forty nine',49],
  ['fifty one',51],['fifty two',52],['fifty three',53],['fifty four',54],['fifty five',55],
  ['twenty',20],['thirty',30],['forty',40],['fifty',50],['sixty',60],
  ['seventy',70],['eighty',80],['ninety',90],
  ['nineteen',19],['eighteen',18],['seventeen',17],['sixteen',16],['fifteen',15],
  ['fourteen',14],['thirteen',13],['twelve',12],['eleven',11],['ten',10],
  ['nine',9],['eight',8],['seven',7],['six',6],['five',5],
  ['four',4],['three',3],['two',2],['one',1],
];

function toNumber(raw) {
  if (!raw) return null;
  let t = raw.toLowerCase().trim().replace(/-/g, ' ');
  t = t.replace(/\b(inches|inch|cm|centimetre|centimeter|and|size)\b/gi, ' ');
  const hasHalf = /\bhalf\b/.test(t);
  t = t.replace(/\bhalf\b/g, '');
  for (const [w, n] of NUM_MAP) t = t.replace(new RegExp(`\\b${w}\\b`, 'g'), String(n));
  const m = t.match(/\d+(?:[.,]\d+)?/);
  if (!m) return null;
  let val = parseFloat(m[0].replace(',', '.'));
  if (hasHalf) val += 0.5;
  return isNaN(val) ? null : val;
}

// ─── Fields ───────────────────────────────────────────────────
const FIELD_DEFS = [
  { key: 'chest',        label: 'Chest / Bust'  },
  { key: 'waist',        label: 'Waist'          },
  { key: 'hip',          label: 'Hip'            },
  { key: 'shoulder',     label: 'Shoulder'       },
  { key: 'sleeveLength', label: 'Sleeve Length'  },
  { key: 'inseam',       label: 'Inseam'         },
  { key: 'neck',         label: 'Neck'           },
  { key: 'backLength',   label: 'Back Length'    },
  { key: 'thigh',        label: 'Thigh'          },
];

const EMPTY = {
  unit:'inches', chest:'', waist:'', hip:'', shoulder:'',
  sleeveLength:'', inseam:'', neck:'', backLength:'', thigh:'', notes:'',
};

// ─── Deepgram Real-Time Hook ──────────────────────────────────
function useDeepgram() {
  const wsRef        = useRef(null);
  const ctxRef       = useRef(null);
  const processorRef = useRef(null);
  const sourceRef    = useRef(null);
  const streamRef    = useRef(null);
  const idxRef       = useRef(0);
  const fieldsRef    = useRef([]);
  const onFillRef    = useRef(null);
  const onDoneRef    = useRef(null);

  const [active,     setActive]     = useState(false);
  const [ready,      setReady]      = useState(false);   // mic + Deepgram connected
  const [currentIdx, setCurrentIdx] = useState(0);
  const [interim,    setInterim]    = useState('');      // live text while speaking
  const [error,      setError]      = useState('');

  const cleanup = () => {
    try { processorRef.current?.disconnect(); } catch (_) {}
    try { sourceRef.current?.disconnect(); }    catch (_) {}
    try { ctxRef.current?.close(); }            catch (_) {}
    try { streamRef.current?.getTracks().forEach(t => t.stop()); } catch (_) {}
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      try { wsRef.current.close(); } catch (_) {}
    }
    wsRef.current = processorRef.current = sourceRef.current = ctxRef.current = streamRef.current = null;
  };

  const startMic = async (ws) => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      streamRef.current = stream;

      // AudioContext at 16 kHz — what Deepgram expects
      const ctx = new AudioContext({ sampleRate: 16000 });
      ctxRef.current = ctx;

      const source = ctx.createMediaStreamSource(stream);
      sourceRef.current = source;

      // ScriptProcessorNode extracts raw PCM frames
      const processor = ctx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;

      processor.onaudioprocess = (e) => {
        if (ws.readyState !== WebSocket.OPEN) return;
        const int16 = toInt16(e.inputBuffer.getChannelData(0));
        ws.send(int16.buffer);
      };

      source.connect(processor);
      processor.connect(ctx.destination); // required to keep processor alive
      setReady(true);
    } catch (err) {
      setError('Microphone access denied. Allow mic permission and try again.');
      cleanup();
      setActive(false);
    }
  };

  const start = (fields, onFill, onDone) => {
    fieldsRef.current  = fields;
    onFillRef.current  = onFill;
    onDoneRef.current  = onDone;
    idxRef.current     = 0;
    setActive(true);
    setCurrentIdx(0);
    setInterim('');
    setError('');
    setReady(false);

    // Connect directly to backend (bypasses Vite proxy which can drop WS upgrades)
    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const host  = import.meta.env.DEV ? 'localhost:5000' : window.location.host;
    const ws = new WebSocket(`${proto}://${host}/ws/transcribe`);
    wsRef.current = ws;

    ws.onmessage = (e) => {
      let msg;
      try { msg = JSON.parse(e.data); } catch (_) { return; }

      if (msg.error) {
        setError(msg.error);
        cleanup(); setActive(false); setReady(false);
        return;
      }

      // Backend says Deepgram is ready — start mic
      if (msg.type === 'ready') {
        startMic(ws);
        return;
      }

      const { transcript, isFinal } = msg;

      // Show live interim text
      if (transcript) setInterim(transcript);

      // Final result → try to extract a number
      if (isFinal && transcript) {
        const val = toNumber(transcript);
        if (val !== null) {
          const key = fieldsRef.current[idxRef.current]?.key;
          if (key) onFillRef.current?.(key, val);
          setInterim('');
          idxRef.current++;
          setCurrentIdx(idxRef.current);

          if (idxRef.current >= fieldsRef.current.length) {
            // All fields done
            cleanup();
            setActive(false);
            setReady(false);
            onDoneRef.current?.();
          }
        }
        // If no number found, keep listening for same field
      }
    };

    ws.onerror = () => {
      setError('Connection error. Check that the server is running.');
      cleanup(); setActive(false); setReady(false);
    };

    ws.onclose = () => {
      setActive(false); setReady(false);
    };
  };

  const skip = () => {
    idxRef.current++;
    setCurrentIdx(idxRef.current);
    setInterim('');
    if (idxRef.current >= fieldsRef.current.length) {
      cleanup(); setActive(false); setReady(false);
      onDoneRef.current?.();
    }
  };

  const stop = () => {
    cleanup();
    setActive(false);
    setReady(false);
    setInterim('');
    setError('');
  };

  // Cleanup on unmount
  useEffect(() => () => cleanup(), []);

  return { active, ready, currentIdx, interim, error, start, skip, stop };
}

// ─── Measurement Form ─────────────────────────────────────────
function MeasurementForm({ customerId, measurement, onClose, onSave }) {
  const [form,   setForm]   = useState(measurement ? { ...EMPTY, ...measurement } : EMPTY);
  const [mode,   setMode]   = useState('voice');
  const [saving, setSaving] = useState(false);
  const [err,    setErr]    = useState('');

  const setVal = (key, val) => setForm(p => ({ ...p, [key]: val }));

  const { active, ready, currentIdx, interim, error, start, skip, stop } = useDeepgram();

  const switchMode = (m) => { stop(); setMode(m); };

  const handleStart = () => {
    start(FIELD_DEFS, setVal, () => {/* done */});
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const data = { ...form, customer: customerId };
      if (measurement?._id) await measurementsAPI.update(measurement._id, data);
      else                   await measurementsAPI.create(data);
      onSave();
    } catch (e) { setErr(e.response?.data?.message || 'Failed to save.'); }
    finally { setSaving(false); }
  };

  const filledCount   = FIELD_DEFS.filter(f => form[f.key] !== '' && form[f.key] != null).length;
  const currentField  = active ? FIELD_DEFS[currentIdx] : null;

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ maxWidth: 660 }}>
        <div className="modal-header">
          <h3>{measurement ? 'Edit Measurements' : 'Add Measurements'}</h3>
          <button className="btn-icon" onClick={onClose}>✕</button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            {err && <div className="alert alert-error">{err}</div>}

            {/* Tabs */}
            <div style={{ display:'flex', gap:8, marginBottom:16 }}>
              {[['voice','🎤 Deepgram AI'],['manual','⌨️ Manual']].map(([m,label]) => (
                <button key={m} type="button" onClick={() => switchMode(m)} style={{
                  flex:1, padding:'9px', borderRadius:8, border:'2px solid',
                  borderColor: mode===m ? 'var(--navy)' : 'var(--gray-200)',
                  background:  mode===m ? 'var(--navy)' : 'white',
                  color:       mode===m ? 'white' : 'var(--gray-600)',
                  fontWeight:600, cursor:'pointer', fontSize:13,
                }}>{label}</button>
              ))}
            </div>

            {/* Unit */}
            <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:14 }}>
              <span style={{ fontSize:13, fontWeight:600 }}>Unit:</span>
              {['inches','cm'].map(u => (
                <button key={u} type="button"
                  className={`btn btn-sm ${form.unit===u ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => setForm({ ...form, unit:u })}>{u}</button>
              ))}
            </div>

            {/* ── VOICE MODE ── */}
            {mode === 'voice' && (
              <div>
                {/* Error */}
                {error && (
                  <div style={{ background:'#fef2f2', border:'1px solid #fca5a5', borderRadius:8, padding:'10px 14px', marginBottom:12, fontSize:13, color:'#dc2626', fontWeight:600 }}>
                    ⚠️ {error}
                  </div>
                )}

                {/* START panel (not recording yet) */}
                {!active && (
                  <div style={{
                    textAlign:'center', padding:'24px 20px', marginBottom:16,
                    background:'var(--gray-50)', borderRadius:12, border:'2px dashed var(--gray-300)',
                  }}>
                    <div style={{ fontSize:40, marginBottom:10 }}>🎤</div>
                    <div style={{ fontWeight:700, fontSize:17, color:'var(--navy)', marginBottom:6 }}>
                      Deepgram Nova-2 · Real-Time AI
                    </div>
                    <div style={{ fontSize:13, color:'var(--gray-500)', marginBottom:6 }}>
                      Streams your voice directly to Deepgram — results appear while you speak
                    </div>
                    <div style={{
                      display:'inline-block', background:'white', border:'1px solid var(--gray-200)',
                      borderRadius:8, padding:'7px 16px', fontSize:11,
                      color:'var(--gray-500)', marginBottom:18, lineHeight:1.9,
                    }}>
                      Chest → Waist → Hip → Shoulder → Sleeve → Inseam → Neck → Back → Thigh
                    </div>
                    <div style={{ fontSize:12, color:'var(--gray-400)', marginBottom:18 }}>
                      Say the number for each field in order — system advances automatically
                    </div>
                    <button type="button" onClick={handleStart} style={{
                      background:'var(--navy)', color:'white', border:'none',
                      borderRadius:10, padding:'13px 40px', fontSize:16, fontWeight:700,
                      cursor:'pointer', boxShadow:'0 4px 14px rgba(0,0,0,0.18)',
                    }}>
                      ▶ Start Recording
                    </button>
                    {filledCount > 0 && (
                      <div style={{ marginTop:10, fontSize:12, color:'var(--gray-400)' }}>
                        {filledCount}/{FIELD_DEFS.length} fields already filled
                      </div>
                    )}
                  </div>
                )}

                {/* ACTIVE panel */}
                {active && (
                  <div style={{ background:'var(--navy)', borderRadius:12, padding:18, marginBottom:16 }}>
                    {/* Header */}
                    <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:14 }}>
                      <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                        {/* Connection status */}
                        <span style={{
                          width:9, height:9, borderRadius:'50%', display:'inline-block', flexShrink:0,
                          background: ready ? '#4ade80' : '#fbbf24',
                          boxShadow: ready ? '0 0 0 3px rgba(74,222,128,0.3)' : '0 0 0 3px rgba(251,191,36,0.3)',
                        }}/>
                        <span style={{ color:'rgba(255,255,255,0.6)', fontSize:12 }}>
                          {ready ? 'Deepgram connected' : 'Connecting…'}
                        </span>
                      </div>
                      <div style={{ display:'flex', gap:8 }}>
                        <button type="button" onClick={skip}
                          style={{ background:'rgba(255,255,255,0.15)', color:'white', border:'none', borderRadius:6, padding:'5px 16px', fontSize:12, fontWeight:600, cursor:'pointer' }}>
                          Skip →
                        </button>
                        <button type="button" onClick={stop}
                          style={{ background:'#ef4444', color:'white', border:'none', borderRadius:6, padding:'5px 16px', fontSize:12, fontWeight:700, cursor:'pointer' }}>
                          ■ Stop
                        </button>
                      </div>
                    </div>

                    {/* Current field */}
                    {currentField && (
                      <div style={{ textAlign:'center', padding:'8px 0 12px' }}>
                        <div style={{
                          display:'inline-flex', alignItems:'center', gap:12,
                          background:'rgba(255,255,255,0.12)', borderRadius:12, padding:'12px 32px',
                        }}>
                          <span style={{
                            width:12, height:12, borderRadius:'50%', background:'#f87171', flexShrink:0,
                            animation: ready ? 'dgPulse 0.7s ease-in-out infinite' : 'none',
                          }}/>
                          <span style={{ color:'white', fontSize:26, fontWeight:800, letterSpacing:'0.5px' }}>
                            {currentField.label}
                          </span>
                        </div>

                        {/* Live interim text from Deepgram */}
                        <div style={{ minHeight:28, marginTop:10 }}>
                          {interim ? (
                            <span style={{
                              display:'inline-block', background:'rgba(255,255,255,0.15)',
                              borderRadius:8, padding:'4px 16px',
                              color:'white', fontSize:20, fontWeight:700,
                            }}>
                              {interim}
                            </span>
                          ) : (
                            <span style={{ color:'rgba(255,255,255,0.35)', fontSize:13 }}>
                              {ready ? 'Speak the number now…' : 'Connecting to Deepgram…'}
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Progress bar */}
                    <div style={{ height:5, background:'rgba(255,255,255,0.1)', borderRadius:3, overflow:'hidden', marginTop:8 }}>
                      <div style={{
                        height:'100%', background:'var(--gold)', borderRadius:3,
                        width:`${(currentIdx / FIELD_DEFS.length) * 100}%`,
                        transition:'width 0.4s ease',
                      }}/>
                    </div>
                    <div style={{ display:'flex', justifyContent:'space-between', marginTop:5, fontSize:11, color:'rgba(255,255,255,0.4)' }}>
                      <span>Field {Math.min(currentIdx + 1, FIELD_DEFS.length)} of {FIELD_DEFS.length}</span>
                      <span>{filledCount} filled</span>
                    </div>

                    <style>{`
                      @keyframes dgPulse {
                        0%,100% { opacity:1; transform:scale(1); }
                        50%      { opacity:0.2; transform:scale(0.55); }
                      }
                    `}</style>
                  </div>
                )}

                {/* Field status grid */}
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8 }}>
                  {FIELD_DEFS.map(({ key, label }, i) => {
                    const isCurrent = active && i === currentIdx;
                    const isDone    = form[key] !== '' && form[key] != null;
                    return (
                      <div key={key} style={{
                        padding:'10px 12px', borderRadius:8, transition:'all 0.2s',
                        border:`2px solid ${isCurrent ? '#ef4444' : isDone ? '#10b981' : 'var(--gray-200)'}`,
                        background: isCurrent ? '#fff5f5' : isDone ? '#f0fdf4' : 'white',
                      }}>
                        <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:5 }}>
                          <span style={{
                            width:22, height:22, borderRadius:'50%', flexShrink:0,
                            display:'flex', alignItems:'center', justifyContent:'center',
                            fontSize:10, fontWeight:800,
                            background: isCurrent ? '#ef4444' : isDone ? '#10b981' : 'var(--gray-200)',
                            color: isCurrent || isDone ? 'white' : 'var(--gray-500)',
                          }}>
                            {isCurrent ? '●' : isDone ? '✓' : i + 1}
                          </span>
                          <span style={{
                            fontSize:11, fontWeight:700, textTransform:'uppercase', letterSpacing:'0.5px',
                            color: isCurrent ? '#ef4444' : isDone ? '#065f46' : 'var(--gray-500)',
                          }}>{label}</span>
                        </div>
                        <input type="number" step="0.5" min="0"
                          value={form[key] ?? ''}
                          onChange={e => setForm(p => ({ ...p, [key]: e.target.value }))}
                          placeholder="—"
                          style={{
                            width:'100%', padding:'7px 10px', borderRadius:6,
                            border:`1.5px solid ${isCurrent ? '#ef4444' : isDone ? '#10b981' : 'var(--gray-200)'}`,
                            fontSize:15, fontWeight: isDone ? 700 : 400,
                            color: isDone ? '#065f46' : 'inherit',
                            background: isCurrent ? '#fff5f5' : isDone ? '#f0fdf4' : 'white',
                            boxSizing:'border-box',
                          }}
                        />
                        {isCurrent && interim && (
                          <div style={{ marginTop:4, fontSize:11, color:'#ef4444', fontStyle:'italic' }}>
                            hearing: "{interim}"
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ── MANUAL MODE ── */}
            {mode === 'manual' && (
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>
                {FIELD_DEFS.map(({ key, label }) => (
                  <div key={key}>
                    <label style={{ fontSize:13, fontWeight:500, color:'var(--gray-700)', display:'block', marginBottom:4 }}>
                      {label}
                    </label>
                    <input type="number" step="0.5" min="0"
                      value={form[key] ?? ''}
                      onChange={e => setForm(p => ({ ...p, [key]: e.target.value }))}
                      placeholder="—"
                      style={{ width:'100%', padding:'9px 12px', borderRadius:6, border:'1.5px solid var(--gray-300)', fontSize:14, boxSizing:'border-box' }}
                    />
                  </div>
                ))}
              </div>
            )}

            {/* Notes */}
            <div style={{ marginTop:14 }}>
              <label style={{ fontSize:13, fontWeight:500, color:'var(--gray-700)', display:'block', marginBottom:4 }}>Notes</label>
              <textarea value={form.notes ?? ''} onChange={e => setForm(p => ({ ...p, notes:e.target.value }))}
                placeholder="Any fitting notes…"
                style={{ width:'100%', padding:'8px 12px', borderRadius:6, border:'1.5px solid var(--gray-300)', fontSize:13, resize:'vertical', minHeight:56, boxSizing:'border-box' }} />
            </div>
          </div>

          <div className="modal-footer">
            <span style={{ flex:1, fontSize:13, color:'var(--gray-500)' }}>
              {filledCount > 0 ? `${filledCount} / ${FIELD_DEFS.length} filled` : ''}
            </span>
            <button type="button" className="btn btn-outline" onClick={() => { stop(); onClose(); }}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving…' : measurement ? 'Update' : 'Save Measurements'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Measurement Card ─────────────────────────────────────────
function MeasurementCard({ m, onEdit, onDelete }) {
  return (
    <div className="card" style={{ marginBottom:14 }}>
      <div className="card-body">
        <div className="flex items-center justify-between mb-16">
          <div>
            <div style={{ fontWeight:600, fontSize:14, color:'var(--navy)' }}>
              {new Date(m.createdAt).toLocaleDateString('en-IN',{ day:'numeric',month:'long',year:'numeric' })}
            </div>
            <div style={{ fontSize:12, color:'var(--gray-400)' }}>Unit: {m.unit}</div>
          </div>
          <div className="flex gap-8">
            <button className="btn btn-sm btn-outline" onClick={() => onEdit(m)}>Edit</button>
            <button className="btn btn-sm btn-danger"  onClick={() => onDelete(m._id)}>Delete</button>
          </div>
        </div>
        {FIELD_DEFS.some(f => m[f.key]) && (
          <div className="measurement-grid">
            {FIELD_DEFS.filter(f => m[f.key]).map(({ key, label }) => (
              <div className="measurement-item" key={key}>
                <div className="m-label">{label}</div>
                <div className="m-value">{m[key]}</div>
                <div className="m-unit">{m.unit}</div>
              </div>
            ))}
          </div>
        )}
        {m.notes && <div style={{ marginTop:8, fontSize:13, color:'var(--gray-600)' }}><b>Notes:</b> {m.notes}</div>}
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────
export default function CustomerDetail() {
  const { id } = useParams();
  const [customer,     setCustomer]     = useState(null);
  const [measurements, setMeasurements] = useState([]);
  const [orders,       setOrders]       = useState([]);
  const [showForm,     setShowForm]     = useState(false);
  const [editMeas,     setEditMeas]     = useState(null);
  const [loading,      setLoading]      = useState(true);

  const load = async () => {
    try {
      const [cR, mR, oR] = await Promise.all([
        customersAPI.getOne(id),
        measurementsAPI.getByCustomer(id),
        ordersAPI.getAll({ customerId: id }),
      ]);
      setCustomer(cR.data); setMeasurements(mR.data); setOrders(oR.data);
    } catch {}
    setLoading(false);
  };
  useEffect(() => { load(); }, [id]);

  const deleteMeas = async (mid) => {
    if (!window.confirm('Delete this measurement?')) return;
    await measurementsAPI.delete(mid); load();
  };

  if (loading) return <div style={{ textAlign:'center', paddingTop:80, color:'var(--gray-400)' }}>Loading…</div>;
  if (!customer) return <div className="page-body"><div className="alert alert-error">Customer not found.</div></div>;

  const badge = (s) => {
    const m = { Pending:'pending','In Progress':'progress',Completed:'completed',Delivered:'delivered',Assigned:'progress' };
    return <span className={`badge badge-${m[s]||'pending'}`}>{s}</span>;
  };
  const initials = customer.name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0,2);

  return (
    <div>
      <div className="page-header">
        <div>
          <Link to="/customers" className="back-link">← Customers</Link>
          <div className="flex items-center gap-12">
            <div className="avatar" style={{ width:46, height:46, fontSize:17 }}>{initials}</div>
            <div>
              <h2>{customer.name}</h2>
              <p>{customer.phone}{customer.email ? ` · ${customer.email}` : ''}</p>
            </div>
          </div>
        </div>
        <button className="btn btn-gold" onClick={() => { setEditMeas(null); setShowForm(true); }}>
          🎤 Add Measurements
        </button>
      </div>

      <div className="page-body">
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:20 }}>
          <div>
            <div className="flex items-center justify-between mb-16">
              <h3 className="section-title" style={{ marginBottom:0 }}>Measurement History</h3>
              <span style={{ fontSize:13, color:'var(--gray-400)' }}>{measurements.length} record{measurements.length!==1?'s':''}</span>
            </div>
            {measurements.length === 0 ? (
              <div className="card"><div className="empty-state">
                <p style={{ marginBottom:14 }}>No measurements yet.</p>
                <button className="btn btn-gold" onClick={() => { setEditMeas(null); setShowForm(true); }}>
                  🎤 Add First Measurement
                </button>
              </div></div>
            ) : measurements.map(m => (
              <MeasurementCard key={m._id} m={m}
                onEdit={m => { setEditMeas(m); setShowForm(true); }}
                onDelete={deleteMeas} />
            ))}
          </div>

          <div>
            <div className="flex items-center justify-between mb-16">
              <h3 className="section-title" style={{ marginBottom:0 }}>Orders</h3>
              <Link to="/orders" style={{ fontSize:13, color:'var(--navy)', textDecoration:'none', fontWeight:500 }}>View all →</Link>
            </div>
            {orders.length === 0 ? (
              <div className="card"><div className="empty-state"><p>No orders yet.</p></div></div>
            ) : (
              <div className="card"><div className="table-wrap"><table>
                <thead><tr><th>Garment</th><th>Total</th><th>Due</th><th>Status</th></tr></thead>
                <tbody>{orders.map(o => (
                  <tr key={o._id}>
                    <td>
                      <div style={{ fontWeight:500 }}>{o.garmentType}</div>
                      <div style={{ fontSize:12, color:'var(--gray-400)' }}>{o.description?.slice(0,35)}</div>
                    </td>
                    <td>₹{(o.totalAmount||0).toLocaleString()}</td>
                    <td style={{ fontSize:13 }}>{o.dueDate ? new Date(o.dueDate).toLocaleDateString('en-IN') : '—'}</td>
                    <td>{badge(o.status)}</td>
                  </tr>
                ))}</tbody>
              </table></div></div>
            )}
            <div className="card" style={{ marginTop:16 }}><div className="card-body">
              <h3 className="section-title">Customer Info</h3>
              <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
                {[
                  ['Phone',  customer.phone],
                  ['Email',  customer.email   || '—'],
                  ['Address',customer.address || '—'],
                  ['Joined', new Date(customer.createdAt).toLocaleDateString('en-IN',{day:'numeric',month:'long',year:'numeric'})],
                  ['Notes',  customer.notes   || '—'],
                ].map(([k,v]) => (
                  <div key={k} style={{ display:'flex', gap:12, fontSize:14 }}>
                    <span style={{ color:'var(--gray-500)', width:70, flexShrink:0 }}>{k}</span>
                    <span style={{ color:'var(--gray-800)' }}>{v}</span>
                  </div>
                ))}
              </div>
            </div></div>
          </div>
        </div>
      </div>

      {showForm && (
        <MeasurementForm customerId={id} measurement={editMeas}
          onClose={() => { setShowForm(false); setEditMeas(null); }}
          onSave={()  => { setShowForm(false); setEditMeas(null); load(); }} />
      )}
    </div>
  );
}
