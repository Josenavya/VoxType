import { useState, useEffect } from 'react';
import { tailorsAPI, ordersAPI } from '../api';

function TailorModal({ tailor, onClose, onSave }) {
  const [form, setForm] = useState(tailor || { name:'', phone:'', specialty:'', notes:'' });
  const [saving, setSaving] = useState(false);
  const [error, setError]   = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name || !form.phone) { setError('Name and phone required.'); return; }
    setSaving(true);
    try {
      if (tailor?._id) await tailorsAPI.update(tailor._id, form);
      else             await tailorsAPI.create(form);
      onSave();
    } catch (err) { setError(err.response?.data?.message || 'Failed to save.'); }
    finally { setSaving(false); }
  };

  return (
    <div className="modal-overlay" onClick={e=>e.target===e.currentTarget&&onClose()}>
      <div className="modal">
        <div className="modal-header">
          <h3>{tailor ? 'Edit Tailor' : 'Add Tailor'}</h3>
          <button className="btn-icon" onClick={onClose}>✕</button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            {error && <div className="alert alert-error">{error}</div>}
            <div className="form-grid">
              <div className="form-group"><label>Full Name *</label>
                <input value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="e.g. Rajan Kumar" /></div>
              <div className="form-group"><label>Phone *</label>
                <input value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})} placeholder="e.g. 9876543210" /></div>
              <div className="form-group"><label>Specialty</label>
                <input value={form.specialty} onChange={e=>setForm({...form,specialty:e.target.value})} placeholder="e.g. Ladies wear, Suit, Blouse" /></div>
              <div className="form-group full-width"><label>Notes</label>
                <textarea value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})} placeholder="Any notes..." /></div>
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>{saving?'Saving...':tailor?'Update':'Add Tailor'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

function TailorOrdersModal({ tailor, onClose }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    tailorsAPI.getOrders(tailor._id).then(r=>{ setOrders(r.data); setLoading(false); }).catch(()=>setLoading(false));
  }, [tailor._id]);

  const badge = (s) => {
    const m = {Pending:'pending',Assigned:'progress','In Progress':'progress',Completed:'completed',Delivered:'delivered'};
    return <span className={`badge badge-${m[s]||'pending'}`}>{s}</span>;
  };

  return (
    <div className="modal-overlay" onClick={e=>e.target===e.currentTarget&&onClose()}>
      <div className="modal" style={{ maxWidth:620 }}>
        <div className="modal-header">
          <h3>Orders — {tailor.name}</h3>
          <button className="btn-icon" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">
          {loading ? <p>Loading...</p> : orders.length===0 ? (
            <div className="empty-state"><p>No orders assigned yet.</p></div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Customer</th><th>Garment</th><th>Due</th><th>Amount</th><th>Status</th></tr></thead>
                <tbody>
                  {orders.map(o=>(
                    <tr key={o._id}>
                      <td><div style={{ fontWeight:500 }}>{o.customer?.name}</div><div style={{ fontSize:12,color:'var(--gray-400)' }}>{o.customer?.phone}</div></td>
                      <td>{o.garmentType}</td>
                      <td style={{ fontSize:13 }}>{o.dueDate?new Date(o.dueDate).toLocaleDateString('en-IN'):'—'}</td>
                      <td>₹{o.totalAmount?.toLocaleString()}</td>
                      <td>{badge(o.status)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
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

export default function Tailors() {
  const [tailors, setTailors]     = useState([]);
  const [loading, setLoading]     = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editTailor, setEdit]     = useState(null);
  const [viewTailor, setView]     = useState(null);
  const [orderCounts, setOrderCounts] = useState({});

  const load = async () => {
    setLoading(true);
    try {
      const [tr, or] = await Promise.all([tailorsAPI.getAll(), ordersAPI.getAll()]);
      setTailors(tr.data);
      const counts = {};
      or.data.forEach(o => {
        if (o.assignedTailor?._id) {
          counts[o.assignedTailor._id] = (counts[o.assignedTailor._id]||0)+1;
        }
      });
      setOrderCounts(counts);
    } catch {}
    setLoading(false);
  };
  useEffect(()=>{ load(); },[]);

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Remove tailor "${name}"?`)) return;
    await tailorsAPI.delete(id); load();
  };

  const initials = n => n.split(' ').map(w=>w[0]).join('').toUpperCase().slice(0,2);

  return (
    <div>
      <div className="page-header">
        <div><h2>Tailors</h2><p>Manage your tailors and track their workload</p></div>
        <button className="btn btn-primary" onClick={()=>{ setEdit(null); setShowModal(true); }}>
          + Add Tailor
        </button>
      </div>

      <div className="page-body">
        {/* Workload summary */}
        {tailors.length > 0 && (
          <div className="stats-grid" style={{ marginBottom:20 }}>
            {tailors.map(t=>(
              <div key={t._id} className="stat-card" style={{ cursor:'pointer' }} onClick={()=>setView(t)}>
                <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:8 }}>
                  <div className="avatar">{initials(t.name)}</div>
                  <div>
                    <div style={{ fontWeight:600, fontSize:14 }}>{t.name}</div>
                    <div style={{ fontSize:12, color:'var(--gray-400)' }}>{t.specialty||'General'}</div>
                  </div>
                </div>
                <div className="value" style={{ fontSize:28 }}>{orderCounts[t._id]||0}</div>
                <div className="sub">active orders</div>
              </div>
            ))}
          </div>
        )}

        <div className="card">
          {loading ? <div className="empty-state"><p>Loading...</p></div>
          : tailors.length===0 ? (
            <div className="empty-state">
              <p>No tailors added yet.</p>
              <button className="btn btn-outline btn-sm" style={{ marginTop:10 }} onClick={()=>{ setEdit(null); setShowModal(true); }}>Add First Tailor</button>
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Tailor</th><th>Phone</th><th>Specialty</th><th>Active Orders</th><th>Actions</th></tr></thead>
                <tbody>
                  {tailors.map(t=>(
                    <tr key={t._id}>
                      <td>
                        <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                          <div className="avatar">{initials(t.name)}</div>
                          <div style={{ fontWeight:600 }}>{t.name}</div>
                        </div>
                      </td>
                      <td>{t.phone}</td>
                      <td>{t.specialty||'—'}</td>
                      <td>
                        <span style={{ background:'var(--blue-light)', color:'var(--blue)', padding:'3px 10px', borderRadius:20, fontSize:13, fontWeight:600 }}>
                          {orderCounts[t._id]||0} orders
                        </span>
                      </td>
                      <td>
                        <div className="flex gap-8">
                          <button className="btn btn-sm btn-outline" onClick={()=>setView(t)}>View Orders</button>
                          <button className="btn btn-sm btn-outline" onClick={()=>{ setEdit(t); setShowModal(true); }}>Edit</button>
                          <button className="btn btn-sm btn-danger"  onClick={()=>handleDelete(t._id,t.name)}>Remove</button>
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

      {showModal && <TailorModal tailor={editTailor} onClose={()=>{ setShowModal(false); setEdit(null); }} onSave={()=>{ setShowModal(false); setEdit(null); load(); }} />}
      {viewTailor && <TailorOrdersModal tailor={viewTailor} onClose={()=>setView(null)} />}
    </div>
  );
}
