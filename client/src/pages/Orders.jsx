import { useState, useEffect } from 'react';
import { ordersAPI, customersAPI, measurementsAPI, tailorsAPI } from '../api';

const STATUSES  = ['All','Pending','Assigned','In Progress','Completed','Delivered'];
const GARMENTS  = ['Shirt','Pant','Suit','Blouse','Saree Blouse','Kurta','Dress','Other'];
const GST_RATE  = 5;

const badge = (s) => {
  const m = {Pending:'pending',Assigned:'progress','In Progress':'progress',Completed:'completed',Delivered:'delivered'};
  return <span className={`badge badge-${m[s]||'pending'}`}>{s}</span>;
};

// ── Billing calculator helper ─────────────────────────────────
function calcBill({ stitchingCost=0, materialCost=0, customerProvidesMaterial=false }) {
  const sc       = Number(stitchingCost)||0;
  const mc       = customerProvidesMaterial ? 0 : (Number(materialCost)||0);
  const subtotal = sc + mc;
  const gst      = parseFloat((subtotal * GST_RATE / 100).toFixed(2));
  const total    = parseFloat((subtotal + gst).toFixed(2));
  return { subtotal, gst, total };
}

// ── Order Modal ────────────────────────────────────────────────
function OrderModal({ order, onClose, onSave }) {
  const [customers, setCustomers]   = useState([]);
  const [tailors, setTailors]       = useState([]);
  const [measurements, setMeasurements] = useState([]);
  const [saving, setSaving]         = useState(false);
  const [error, setError]           = useState('');

  const initForm = order ? {
    customer: order.customer?._id||order.customer||'',
    measurement: order.measurement?._id||order.measurement||'',
    assignedTailor: order.assignedTailor?._id||order.assignedTailor||'',
    description: order.description||'',
    garmentType: order.garmentType||'Other',
    status: order.status||'Pending',
    customerProvidesMaterial: order.customerProvidesMaterial||false,
    stitchingCost: order.stitchingCost||'',
    materialCost: order.materialCost||'',
    advancePaid: order.advancePaid||'',
    dueDate: order.dueDate?order.dueDate.slice(0,10):'',
    notes: order.notes||'',
  } : {
    customer:'', measurement:'', assignedTailor:'', description:'',
    garmentType:'Other', status:'Pending', customerProvidesMaterial:false,
    stitchingCost:'', materialCost:'', advancePaid:'', dueDate:'', notes:'',
  };
  const [form, setForm] = useState(initForm);
  const bill = calcBill(form);

  useEffect(() => {
    Promise.all([customersAPI.getAll(), tailorsAPI.getAll()])
      .then(([cr,tr]) => { setCustomers(cr.data); setTailors(tr.data); })
      .catch(()=>{});
  }, []);

  useEffect(() => {
    if (!form.customer) { setMeasurements([]); return; }
    measurementsAPI.getByCustomer(form.customer).then(r=>setMeasurements(r.data)).catch(()=>{});
  }, [form.customer]);

  const f = (key,val) => setForm(p=>({...p,[key]:val}));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.customer||!form.description||!form.stitchingCost) {
      setError('Customer, description and stitching cost are required.'); return;
    }
    setSaving(true);
    try {
      const data = {
        ...form,
        measurement: form.measurement||undefined,
        assignedTailor: form.assignedTailor||undefined,
        gstPercent: GST_RATE,
        gstAmount: bill.gst,
        totalAmount: bill.total,
      };
      if (order?._id) await ordersAPI.update(order._id, data);
      else            await ordersAPI.create(data);
      onSave();
    } catch (err) { setError(err.response?.data?.message||'Failed to save.'); }
    finally { setSaving(false); }
  };

  const balance = bill.total - (Number(form.advancePaid)||0);

  return (
    <div className="modal-overlay" onClick={e=>e.target===e.currentTarget&&onClose()}>
      <div className="modal" style={{ maxWidth:660 }}>
        <div className="modal-header">
          <h3>{order?'Edit Order':'New Order'}</h3>
          <button className="btn-icon" onClick={onClose}>✕</button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            {error&&<div className="alert alert-error">{error}</div>}
            <div className="form-grid">

              {/* Customer */}
              <div className="form-group">
                <label>Customer *</label>
                <select value={form.customer} onChange={e=>f('customer',e.target.value)}>
                  <option value="">Select customer...</option>
                  {customers.map(c=><option key={c._id} value={c._id}>{c.name} — {c.phone}</option>)}
                </select>
              </div>

              {/* Measurement */}
              <div className="form-group">
                <label>Measurement</label>
                <select value={form.measurement} onChange={e=>f('measurement',e.target.value)} disabled={!form.customer}>
                  <option value="">None (optional)</option>
                  {measurements.map(m=><option key={m._id} value={m._id}>{new Date(m.createdAt).toLocaleDateString('en-IN')} — {m.unit}</option>)}
                </select>
              </div>

              {/* Description */}
              <div className="form-group full-width">
                <label>Description *</label>
                <input value={form.description} onChange={e=>f('description',e.target.value)} placeholder="e.g. White formal shirt with collar" />
              </div>

              {/* Garment + Status */}
              <div className="form-group">
                <label>Garment Type</label>
                <select value={form.garmentType} onChange={e=>f('garmentType',e.target.value)}>
                  {GARMENTS.map(g=><option key={g}>{g}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Status</label>
                <select value={form.status} onChange={e=>f('status',e.target.value)}>
                  {STATUSES.filter(s=>s!=='All').map(s=><option key={s}>{s}</option>)}
                </select>
              </div>

              {/* Assign Tailor */}
              <div className="form-group full-width">
                <label>Assign to Tailor</label>
                <select value={form.assignedTailor} onChange={e=>f('assignedTailor',e.target.value)}>
                  <option value="">Not assigned</option>
                  {tailors.map(t=><option key={t._id} value={t._id}>{t.name}{t.specialty?` — ${t.specialty}`:''}</option>)}
                </select>
              </div>
            </div>

            {/* ── Billing Section ── */}
            <div style={{ background:'var(--gray-50)', border:'1.5px solid var(--gray-200)', borderRadius:10, padding:16, marginTop:4, marginBottom:4 }}>
              <div style={{ fontWeight:700, color:'var(--navy)', fontSize:14, marginBottom:12 }}>💰 Billing</div>

              {/* Material toggle */}
              <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:12, padding:'10px 14px', background:'white', borderRadius:8, border:'1px solid var(--gray-200)' }}>
                <input type="checkbox" id="cpm" checked={form.customerProvidesMaterial}
                  onChange={e=>f('customerProvidesMaterial',e.target.checked)} style={{ width:16,height:16,cursor:'pointer' }} />
                <label htmlFor="cpm" style={{ cursor:'pointer', fontWeight:500, fontSize:14 }}>
                  Customer provides material — <span style={{ color:'var(--gray-500)', fontWeight:400 }}>only stitching cost applies</span>
                </label>
              </div>

              <div className="form-grid">
                <div className="form-group">
                  <label>Stitching Cost (₹) *</label>
                  <input type="number" min="0" value={form.stitchingCost} onChange={e=>f('stitchingCost',e.target.value)} placeholder="e.g. 500" />
                </div>
                {!form.customerProvidesMaterial && (
                  <div className="form-group">
                    <label>Material Cost (₹)</label>
                    <input type="number" min="0" value={form.materialCost} onChange={e=>f('materialCost',e.target.value)} placeholder="e.g. 800" />
                  </div>
                )}
                <div className="form-group">
                  <label>Advance Paid (₹)</label>
                  <input type="number" min="0" value={form.advancePaid} onChange={e=>f('advancePaid',e.target.value)} placeholder="e.g. 300" />
                </div>
                <div className="form-group">
                  <label>Due Date</label>
                  <input type="date" value={form.dueDate} onChange={e=>f('dueDate',e.target.value)} />
                </div>
              </div>

              {/* Bill breakdown */}
              {(Number(form.stitchingCost)>0) && (
                <div style={{ marginTop:12, background:'white', borderRadius:8, border:'1px solid var(--gray-200)', overflow:'hidden' }}>
                  {[
                    ['Stitching Cost', `₹${(Number(form.stitchingCost)||0).toLocaleString()}`, false],
                    !form.customerProvidesMaterial && ['Material Cost', `₹${(Number(form.materialCost)||0).toLocaleString()}`, false],
                    ['Subtotal', `₹${bill.subtotal.toLocaleString()}`, false],
                    [`GST (${GST_RATE}%)`, `₹${bill.gst.toLocaleString()}`, false],
                    ['Total Amount', `₹${bill.total.toLocaleString()}`, true],
                    ['Advance Paid', `₹${(Number(form.advancePaid)||0).toLocaleString()}`, false],
                    ['Balance Due', `₹${balance.toLocaleString()}`, balance > 0],
                  ].filter(Boolean).map(([label,value,highlight])=>(
                    <div key={label} style={{
                      display:'flex', justifyContent:'space-between', padding:'8px 14px',
                      borderBottom:'1px solid var(--gray-100)',
                      background: highlight&&label==='Total Amount' ? '#f0f9ff' : undefined,
                      fontWeight: highlight ? 700 : 400,
                      color: highlight&&label==='Balance Due' ? 'var(--red)' : highlight ? 'var(--navy)' : 'var(--gray-700)',
                      fontSize: highlight&&label==='Total Amount' ? 15 : 14,
                    }}>
                      <span>{label}</span><span>{value}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Notes */}
            <div className="form-group" style={{ marginTop:8 }}>
              <label>Notes</label>
              <textarea value={form.notes} onChange={e=>f('notes',e.target.value)} placeholder="Special instructions..." />
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving?'Saving...':order?'Update Order':'Create Order'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Bill Receipt Modal ─────────────────────────────────────────
function BillModal({ order, onClose }) {
  const now = new Date();
  return (
    <div className="modal-overlay" onClick={e=>e.target===e.currentTarget&&onClose()}>
      <div className="modal" style={{ maxWidth:420 }}>
        <div className="modal-header">
          <h3>Bill / Receipt</h3>
          <div style={{ display:'flex', gap:8 }}>
            <button className="btn btn-sm btn-outline" onClick={()=>window.print()}>🖨 Print</button>
            <button className="btn-icon" onClick={onClose}>✕</button>
          </div>
        </div>
        <div className="modal-body" id="bill-print">
          <div style={{ textAlign:'center', marginBottom:16 }}>
            <div style={{ fontSize:22, fontWeight:700, color:'var(--navy)' }}>✂ Tailor Pro</div>
            <div style={{ fontSize:12, color:'var(--gray-400)' }}>Bill Receipt</div>
            <div style={{ fontSize:12, color:'var(--gray-400)' }}>{now.toLocaleDateString('en-IN',{day:'numeric',month:'long',year:'numeric'})}</div>
          </div>

          <div style={{ background:'var(--gray-50)', borderRadius:8, padding:14, marginBottom:14 }}>
            <div style={{ display:'flex', justifyContent:'space-between', marginBottom:4 }}>
              <span style={{ color:'var(--gray-500)', fontSize:13 }}>Customer</span>
              <span style={{ fontWeight:600 }}>{order.customer?.name}</span>
            </div>
            <div style={{ display:'flex', justifyContent:'space-between', marginBottom:4 }}>
              <span style={{ color:'var(--gray-500)', fontSize:13 }}>Phone</span>
              <span>{order.customer?.phone}</span>
            </div>
            <div style={{ display:'flex', justifyContent:'space-between' }}>
              <span style={{ color:'var(--gray-500)', fontSize:13 }}>Garment</span>
              <span>{order.garmentType} — {order.description}</span>
            </div>
          </div>

          {[
            ['Stitching Cost', `₹${(order.stitchingCost||0).toLocaleString()}`],
            !order.customerProvidesMaterial && ['Material Cost', `₹${(order.materialCost||0).toLocaleString()}`],
            ['Subtotal', `₹${((order.stitchingCost||0)+(order.customerProvidesMaterial?0:(order.materialCost||0))).toLocaleString()}`],
            [`GST (${order.gstPercent||5}%)`, `₹${(order.gstAmount||0).toLocaleString()}`],
          ].filter(Boolean).map(([l,v])=>(
            <div key={l} style={{ display:'flex',justifyContent:'space-between',padding:'6px 0',borderBottom:'1px dashed var(--gray-200)',fontSize:14 }}>
              <span style={{ color:'var(--gray-600)' }}>{l}</span><span>{v}</span>
            </div>
          ))}

          <div style={{ display:'flex',justifyContent:'space-between',padding:'10px 0',fontWeight:700,fontSize:16,color:'var(--navy)',borderBottom:'2px solid var(--navy)' }}>
            <span>Total Amount</span><span>₹{(order.totalAmount||0).toLocaleString()}</span>
          </div>
          <div style={{ display:'flex',justifyContent:'space-between',padding:'8px 0',fontSize:14,color:'var(--gray-600)' }}>
            <span>Advance Paid</span><span>₹{(order.advancePaid||0).toLocaleString()}</span>
          </div>
          <div style={{ display:'flex',justifyContent:'space-between',padding:'8px 0',fontWeight:700,fontSize:15,color:'var(--red)' }}>
            <span>Balance Due</span><span>₹{((order.totalAmount||0)-(order.advancePaid||0)).toLocaleString()}</span>
          </div>

          {order.customerProvidesMaterial && (
            <div style={{ marginTop:12, padding:'8px 12px', background:'var(--green-light)', borderRadius:6, fontSize:12, color:'#065f46' }}>
              ✓ Customer provided material — stitching cost only
            </div>
          )}
        </div>
        <div className="modal-footer">
          <button className="btn btn-outline" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}

// ── Main Orders Page ───────────────────────────────────────────
export default function Orders() {
  const [orders, setOrders]       = useState([]);
  const [tailors, setTailors]     = useState([]);
  const [filter, setFilter]       = useState('All');
  const [loading, setLoading]     = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editOrder, setEditOrder] = useState(null);
  const [billOrder, setBillOrder] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const [or, tr] = await Promise.all([
        ordersAPI.getAll(filter!=='All'?{status:filter}:{}),
        tailorsAPI.getAll(),
      ]);
      setOrders(or.data); setTailors(tr.data);
    } catch {}
    setLoading(false);
  };
  useEffect(()=>{ load(); },[filter]);

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this order?')) return;
    await ordersAPI.delete(id); load();
  };

  const handleStatusChange = async (id, status) => {
    await ordersAPI.update(id,{status}); load();
  };

  const handleTailorAssign = async (id, tailorId) => {
    await ordersAPI.update(id,{ assignedTailor:tailorId||null, status: tailorId?'Assigned':'Pending' });
    load();
  };

  const isOverdue = o => o.dueDate && new Date(o.dueDate)<new Date() && o.status!=='Delivered';

  return (
    <div>
      <div className="page-header">
        <div><h2>Orders & Bills</h2><p>{orders.length} order{orders.length!==1?'s':''}{filter!=='All'?` · ${filter}`:''}</p></div>
        <button className="btn btn-primary" onClick={()=>{ setEditOrder(null); setShowModal(true); }}>+ New Order</button>
      </div>

      <div className="page-body">
        {/* Filter tabs */}
        <div style={{ display:'flex', gap:8, flexWrap:'wrap', marginBottom:20 }}>
          {STATUSES.map(s=>(
            <button key={s} className={`btn btn-sm ${filter===s?'btn-primary':'btn-outline'}`} onClick={()=>setFilter(s)}>{s}</button>
          ))}
        </div>

        <div className="card">
          {loading ? <div className="empty-state"><p>Loading...</p></div>
          : orders.length===0 ? (
            <div className="empty-state">
              <p>No orders found.</p>
              <button className="btn btn-sm btn-outline" style={{ marginTop:10 }} onClick={()=>{ setEditOrder(null); setShowModal(true); }}>Create one</button>
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Garment</th>
                    <th>Assigned Tailor</th>
                    <th>Total</th>
                    <th>Balance</th>
                    <th>Due</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map(o=>(
                    <tr key={o._id} style={{ background:isOverdue(o)?'#fff7f7':undefined }}>
                      <td>
                        <div style={{ fontWeight:600 }}>{o.customer?.name}</div>
                        <div style={{ fontSize:12,color:'var(--gray-400)' }}>{o.customer?.phone}</div>
                      </td>
                      <td>
                        <div style={{ fontWeight:500 }}>{o.garmentType}</div>
                        <div style={{ fontSize:12,color:'var(--gray-400)' }}>{o.description?.slice(0,30)}</div>
                      </td>
                      <td>
                        <select value={o.assignedTailor?._id||o.assignedTailor||''}
                          onChange={e=>handleTailorAssign(o._id,e.target.value)}
                          style={{ border:'1.5px solid var(--gray-200)', borderRadius:6, padding:'4px 8px', fontSize:13, cursor:'pointer', background:'white' }}>
                          <option value="">— Unassigned</option>
                          {tailors.map(t=><option key={t._id} value={t._id}>{t.name}</option>)}
                        </select>
                      </td>
                      <td style={{ fontWeight:600 }}>₹{(o.totalAmount||0).toLocaleString()}</td>
                      <td style={{ fontWeight:600, color:(o.totalAmount-(o.advancePaid||0))>0?'var(--red)':'var(--green)' }}>
                        ₹{((o.totalAmount||0)-(o.advancePaid||0)).toLocaleString()}
                      </td>
                      <td style={{ color:isOverdue(o)?'var(--red)':undefined, fontWeight:isOverdue(o)?600:undefined, fontSize:13 }}>
                        {o.dueDate?new Date(o.dueDate).toLocaleDateString('en-IN'):'—'}
                        {isOverdue(o)&&<div style={{ fontSize:10 }}>OVERDUE</div>}
                      </td>
                      <td>
                        <select value={o.status}
                          onChange={e=>handleStatusChange(o._id,e.target.value)}
                          style={{ border:'none',background:'transparent',fontWeight:500,fontSize:13,cursor:'pointer',color:'var(--gray-700)' }}>
                          {STATUSES.filter(s=>s!=='All').map(s=><option key={s}>{s}</option>)}
                        </select>
                      </td>
                      <td>
                        <div className="flex gap-8">
                          <button className="btn btn-sm btn-gold" onClick={()=>setBillOrder(o)}>Bill</button>
                          <button className="btn btn-sm btn-outline" onClick={()=>{ setEditOrder(o); setShowModal(true); }}>Edit</button>
                          <button className="btn btn-sm btn-danger" onClick={()=>handleDelete(o._id)}>Del</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {showModal && <OrderModal order={editOrder}
        onClose={()=>{ setShowModal(false); setEditOrder(null); }}
        onSave={()=>{ setShowModal(false); setEditOrder(null); load(); }} />}
      {billOrder && <BillModal order={billOrder} onClose={()=>setBillOrder(null)} />}
    </div>
  );
}
