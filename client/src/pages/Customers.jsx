import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { customersAPI } from '../api';

function CustomerModal({ customer, onClose, onSave }) {
  const [form, setForm] = useState(customer || { name: '', phone: '', email: '', address: '', notes: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.phone.trim()) { setError('Name and phone are required.'); return; }
    setSaving(true);
    try {
      if (customer?._id) {
        await customersAPI.update(customer._id, form);
      } else {
        await customersAPI.create(form);
      }
      onSave();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save customer.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-header">
          <h3>{customer ? 'Edit Customer' : 'Add New Customer'}</h3>
          <button className="btn-icon" onClick={onClose}>✕</button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            {error && <div className="alert alert-error">{error}</div>}
            <div className="form-grid">
              <div className="form-group">
                <label>Full Name *</label>
                <input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Ravi Kumar" />
              </div>
              <div className="form-group">
                <label>Phone *</label>
                <input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} placeholder="e.g. 9876543210" />
              </div>
              <div className="form-group">
                <label>Email</label>
                <input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="optional" />
              </div>
              <div className="form-group">
                <label>Address</label>
                <input value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} placeholder="optional" />
              </div>
              <div className="form-group full-width">
                <label>Notes</label>
                <textarea value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} placeholder="Any notes about this customer..." />
              </div>
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : customer ? 'Update' : 'Add Customer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function Customers() {
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editCustomer, setEditCustomer] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await customersAPI.getAll(search);
      setCustomers(res.data);
    } catch { setCustomers([]); }
    setLoading(false);
  };

  useEffect(() => { load(); }, [search]);

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Delete customer "${name}" and all related data?`)) return;
    await customersAPI.delete(id);
    load();
  };

  const openAdd = () => { setEditCustomer(null); setShowModal(true); };
  const openEdit = (c) => { setEditCustomer(c); setShowModal(true); };
  const closeModal = () => { setShowModal(false); setEditCustomer(null); };
  const onSave = () => { closeModal(); load(); };

  const initials = (name) => name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Customers</h2>
          <p>{customers.length} customer{customers.length !== 1 ? 's' : ''} found</p>
        </div>
        <button className="btn btn-primary" onClick={openAdd}>
          <svg style={{ width: 16 }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
          Add Customer
        </button>
      </div>

      <div className="page-body">
        <div className="mb-16">
          <div className="search-bar" style={{ maxWidth: 340 }}>
            <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search by name or phone..."
            />
          </div>
        </div>

        <div className="card">
          {loading ? (
            <div className="empty-state"><p>Loading...</p></div>
          ) : customers.length === 0 ? (
            <div className="empty-state">
              <svg fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
              <p>No customers found. <button className="btn btn-sm btn-outline" onClick={openAdd} style={{ marginLeft: 8 }}>Add one</button></p>
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Phone</th>
                    <th>Email</th>
                    <th>Joined</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {customers.map((c) => (
                    <tr key={c._id}>
                      <td>
                        <div className="flex items-center gap-12">
                          <div className="avatar">{initials(c.name)}</div>
                          <div>
                            <Link to={`/customers/${c._id}`} style={{ fontWeight: 600, color: 'var(--navy)', textDecoration: 'none' }}>
                              {c.name}
                            </Link>
                            {c.address && <div style={{ fontSize: 12, color: 'var(--gray-400)' }}>{c.address}</div>}
                          </div>
                        </div>
                      </td>
                      <td>{c.phone}</td>
                      <td>{c.email || '—'}</td>
                      <td style={{ fontSize: 13, color: 'var(--gray-500)' }}>{new Date(c.createdAt).toLocaleDateString('en-IN')}</td>
                      <td>
                        <div className="flex gap-8">
                          <Link to={`/customers/${c._id}`} className="btn btn-sm btn-outline">View</Link>
                          <button className="btn btn-sm btn-outline" onClick={() => openEdit(c)}>Edit</button>
                          <button className="btn btn-sm btn-danger" onClick={() => handleDelete(c._id, c.name)}>Delete</button>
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

      {showModal && <CustomerModal customer={editCustomer} onClose={closeModal} onSave={onSave} />}
    </div>
  );
}
