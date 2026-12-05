import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ordersAPI, customersAPI, tailorsAPI } from '../api';

const badge = (s) => {
  const m = {Pending:'pending',Assigned:'progress','In Progress':'progress',Completed:'completed',Delivered:'delivered'};
  return <span className={`badge badge-${m[s]||'pending'}`}>{s}</span>;
};

function StatCard({ label, value, sub, iconBg, icon }) {
  return (
    <div className="stat-card">
      <div className="icon" style={{ background:iconBg }}>{icon}</div>
      <div className="label">{label}</div>
      <div className="value">{value}</div>
      <div className="sub">{sub}</div>
    </div>
  );
}

export default function Dashboard() {
  const [stats, setStats]           = useState(null);
  const [recentOrders, setRecent]   = useState([]);
  const [customerCount, setCust]    = useState(0);
  const [tailors, setTailors]       = useState([]);
  const [loading, setLoading]       = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const [sR, oR, cR, tR] = await Promise.all([
          ordersAPI.getStats(),
          ordersAPI.getAll(),
          customersAPI.getAll(),
          tailorsAPI.getAll(),
        ]);
        setStats(sR.data);
        setRecent(oR.data.slice(0,6));
        setCust(cR.data.length);
        setTailors(tR.data);
      } catch {}
      setLoading(false);
    };
    load();
  }, []);

  if (loading) return (
    <div>
      <div className="page-header"><div><h2>Dashboard</h2><p>Loading...</p></div></div>
    </div>
  );

  const tailorLoad = stats?.tailorLoad || [];
  const balance = (stats?.totalRevenue||0) - (stats?.collected||0);

  return (
    <div>
      <div className="page-header">
        <div><h2>Dashboard</h2><p>Business overview — Tailor Pro</p></div>
        <Link to="/orders" className="btn btn-primary" style={{ textDecoration:'none' }}>+ New Order</Link>
      </div>

      <div className="page-body">
        {/* Stats */}
        <div className="stats-grid">
          <StatCard label="Total Customers" value={customerCount} sub="Registered"
            iconBg="#dbeafe" icon={<svg style={{ width:22,color:'#1d4ed8' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"/></svg>} />
          <StatCard label="Total Orders" value={stats?.totalOrders??0} sub={`${stats?.pending??0} pending`}
            iconBg="#fef3c7" icon={<svg style={{ width:22,color:'#d97706' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"/></svg>} />
          <StatCard label="In Progress" value={(stats?.assigned??0)+(stats?.inProgress??0)} sub="Being worked on"
            iconBg="#dbeafe" icon={<svg style={{ width:22,color:'#2563eb' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z"/></svg>} />
          <StatCard label="Total Revenue" value={`₹${(stats?.totalRevenue??0).toLocaleString()}`} sub={`₹${(stats?.collected??0).toLocaleString()} collected`}
            iconBg="#d1fae5" icon={<svg style={{ width:22,color:'#059669' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>} />
          <StatCard label="Balance Due" value={`₹${balance.toLocaleString()}`} sub="Remaining to collect"
            iconBg="#fee2e2" icon={<svg style={{ width:22,color:'#dc2626' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>} />
        </div>

        <div style={{ display:'grid', gridTemplateColumns:'1fr 340px', gap:20 }}>
          {/* Recent Orders */}
          <div className="card">
            <div className="card-body">
              <div className="flex items-center justify-between mb-16">
                <h3 className="section-title" style={{ marginBottom:0 }}>Recent Orders</h3>
                <Link to="/orders" style={{ fontSize:13,color:'var(--navy)',textDecoration:'none',fontWeight:500 }}>View all →</Link>
              </div>
              {recentOrders.length===0 ? (
                <div className="empty-state"><p>No orders yet. <Link to="/orders">Create one</Link></p></div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Customer</th><th>Garment</th><th>Tailor</th><th>Total</th><th>Status</th></tr></thead>
                    <tbody>
                      {recentOrders.map(o=>(
                        <tr key={o._id}>
                          <td><div style={{ fontWeight:500 }}>{o.customer?.name}</div><div style={{ fontSize:12,color:'var(--gray-400)' }}>{o.customer?.phone}</div></td>
                          <td>{o.garmentType}</td>
                          <td style={{ fontSize:13 }}>{o.assignedTailor?.name||<span style={{ color:'var(--gray-400)' }}>Unassigned</span>}</td>
                          <td style={{ fontWeight:600 }}>₹{(o.totalAmount||0).toLocaleString()}</td>
                          <td>{badge(o.status)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Tailor Workload */}
          <div className="card">
            <div className="card-body">
              <div className="flex items-center justify-between mb-16">
                <h3 className="section-title" style={{ marginBottom:0 }}>Tailor Workload</h3>
                <Link to="/tailors" style={{ fontSize:13,color:'var(--navy)',textDecoration:'none',fontWeight:500 }}>Manage →</Link>
              </div>
              {tailors.length===0 ? (
                <div className="empty-state" style={{ padding:'24px 0' }}>
                  <p style={{ marginBottom:8 }}>No tailors added.</p>
                  <Link to="/tailors" className="btn btn-sm btn-outline" style={{ textDecoration:'none' }}>Add Tailor</Link>
                </div>
              ) : (
                <div style={{ display:'flex',flexDirection:'column',gap:10 }}>
                  {tailors.map(t=>{
                    const load = tailorLoad.find(l=>String(l._id)===String(t._id));
                    const count = load?.count||0;
                    const max = Math.max(...tailors.map(tt=>{
                      const l=tailorLoad.find(x=>String(x._id)===String(tt._id));
                      return l?.count||0;
                    }), 1);
                    const pct = Math.round((count/max)*100);
                    const initials = t.name.split(' ').map(w=>w[0]).join('').toUpperCase().slice(0,2);
                    return (
                      <div key={t._id} style={{ display:'flex',alignItems:'center',gap:10 }}>
                        <div className="avatar" style={{ width:32,height:32,fontSize:12,flexShrink:0 }}>{initials}</div>
                        <div style={{ flex:1 }}>
                          <div style={{ display:'flex',justifyContent:'space-between',fontSize:13,fontWeight:500,marginBottom:3 }}>
                            <span>{t.name}</span>
                            <span style={{ color:'var(--gray-500)' }}>{count} orders</span>
                          </div>
                          <div style={{ height:6,background:'var(--gray-100)',borderRadius:3,overflow:'hidden' }}>
                            <div style={{ width:`${pct}%`,height:'100%',background:'var(--navy)',borderRadius:3,transition:'width 0.5s' }} />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
