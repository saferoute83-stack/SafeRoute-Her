import React, { useState, useEffect } from 'react';
import { Shield, Users, Building, Activity, RefreshCw, Megaphone } from 'lucide-react';
import { Facility, Announcement, UserRole } from '../types';
import { api } from '../services/api';

interface AdminUser {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  role: string;
  status: string;
  last_active?: string;
}

interface ActivityLog { id: string; timestamp: string; level: string; category: string; message: string; }
interface AuditLog { id: string; admin_name: string; action: string; target: string; details: string; timestamp: string; }

type Tab = 'users' | 'announcements' | 'facilities' | 'health' | 'logs' | 'audit';

const SEVERITIES = ['info', 'warning', 'critical'] as const;

export const AdminDashboard: React.FC<{ role: UserRole }> = ({ role }) => {
  const isSuper = role === 'super_admin';
  const [activeTab, setActiveTab] = useState<Tab>('users');
  const [metrics, setMetrics] = useState<any>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [healthData, setHealthData] = useState<any>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [refresh, requestRefresh] = React.useReducer(n=>n+1,0);
  const [loaded, setLoaded] = useState<Tab>();
  const [failed, setFailed] = useState<Tab>();
  const [metricsFailed,setMetricsFailed] = useState(false);
  const loading = activeTab !== loaded && activeTab !== failed;
  const [banner, setBanner] = useState<{ kind: 'error' | 'ok'; msg: string } | null>(null);

  // Announcement composer state
  const [draftTitle, setDraftTitle] = useState('');
  const [draftBody, setDraftBody] = useState('');
  const [draftSeverity, setDraftSeverity] = useState<string>('info');

  const flash = (kind: 'error' | 'ok', msg: string) => {
    setBanner({ kind, msg });
    setTimeout(() => setBanner((b) => (b && b.msg === msg ? null : b)), 5000);
  };

  // A slow health probe or a denied audit read should not hide other tabs.
  // Load only the requested records and discard stale responses on switches.
  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(()=>controller.abort(),15000);
    let active = true;
    setMetrics(null);
    setMetricsFailed(false);
    api.admin.getMetrics(controller.signal).then(data=>{ if (active) setMetrics(data); })
      .catch(()=>{ if (active) setMetricsFailed(true); }).finally(()=>clearTimeout(timeout));
    return ()=>{ active=false; clearTimeout(timeout); controller.abort(); };
  },[refresh]);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(()=>controller.abort(),15000);
    let active = true;
    setFailed(undefined);
    setLoaded(undefined);
    const load = async () => {
      const { signal } = controller;
      switch (activeTab) {
        case 'users': return api.admin.getUsers(signal).then(rows=>{if(active) setUsers(rows);});
        case 'facilities': return api.admin.getFacilities(signal).then(rows=>{if(active) setFacilities(rows);});
        case 'announcements': return api.admin.listAnnouncements(signal).then(rows=>{if(active) setAnnouncements(rows);});
        case 'logs': return api.admin.getLogs(signal).then(rows=>{if(active) setActivityLogs(rows);});
        case 'audit': return api.admin.getAudit(signal).then(rows=>{if(active) setAuditLogs(rows);});
        case 'health': return api.admin.getHealth(signal).then(data=>{if(active) setHealthData(data);});
      }
    };
    load().then(()=>{if(active) setLoaded(activeTab);})
      .catch(()=>{if(active) setFailed(activeTab);}).finally(()=>clearTimeout(timeout));
    return ()=>{active=false; clearTimeout(timeout); controller.abort();};
  }, [activeTab,refresh]);

  // --- User actions --------------------------------------------------------
  const toggleStatus = async (u: AdminUser) => {
    const next = u.status === 'Active' ? 'Suspended' : 'Active';
    try {
      await api.admin.setUserStatus(u.id, next);
      setUsers((prev) => prev.map((x) => (x.id === u.id ? { ...x, status: next } : x)));
    } catch (e: any) { flash('error', e.message); }
  };

  const changeRole = async (u: AdminUser, newRole: 'user' | 'admin') => {
    try {
      const updated = await api.admin.setUserRole(u.id, newRole);
      setUsers((prev) => prev.map((x) => (x.id === u.id ? { ...x, role: updated.role } : x)));
      flash('ok', `${u.full_name} is now ${newRole}.`);
    } catch (e: any) { flash('error', e.message); }
  };

  const removeUser = async (u: AdminUser) => {
    if (!confirm(`Permanently remove ${u.full_name}?`)) return;
    try {
      await api.admin.deleteUser(u.id);
      setUsers((prev) => prev.filter((x) => x.id !== u.id));
    } catch (e: any) { flash('error', e.message); }
  };

  const removeFacility = async (id: string) => {
    if (!confirm('De-register this facility from the seed list?')) return;
    try {
      await api.admin.deleteFacility(id);
      setFacilities((prev) => prev.filter((f) => f.id !== id));
    } catch (e: any) { flash('error', e.message); }
  };

  // --- Announcement actions ------------------------------------------------
  const createDraft = async () => {
    if (!draftTitle.trim() || !draftBody.trim()) { flash('error', 'Title and body are required.'); return; }
    try {
      const ann = await api.admin.createAnnouncement({ title: draftTitle.trim(), body: draftBody.trim(), severity: draftSeverity });
      setAnnouncements((prev) => [ann, ...prev]);
      setDraftTitle(''); setDraftBody(''); setDraftSeverity('info');
      flash('ok', 'Draft saved. No users were notified — publish it to notify.');
    } catch (e: any) { flash('error', e.message); }
  };

  const publish = async (ann: Announcement) => {
    if (!confirm(`Publish "${ann.title}"? This will notify all users.`)) return;
    try {
      const res = await api.admin.publishAnnouncement(ann.id);
      setAnnouncements((prev) => prev.map((a) => (a.id === ann.id ? res.announcement : a)));
      if (res.notificationsConfirmed === false) {
        flash('error', 'Published, but we couldn’t confirm the inbox notifications.');
        return;
      }
      flash('ok', res.status === 'already_published'
        ? 'Already published — no new notifications sent.'
        : `Published. Created ${res.notified} inbox notifications.`);
    } catch (e: any) { flash('error', e.message); }
  };

  const deleteAnnouncement = async (ann: Announcement) => {
    if (!confirm(`Delete "${ann.title}"?`)) return;
    try {
      await api.admin.deleteAnnouncement(ann.id);
      setAnnouncements((prev) => prev.filter((a) => a.id !== ann.id));
    } catch (e: any) { flash('error', e.message); }
  };

  const roleBadge = (r: string) =>
    r === 'super_admin' ? 'bg-purple-100 text-purple-800'
    : r === 'admin' ? 'bg-indigo-100 text-indigo-800'
    : 'bg-slate-100 text-slate-700';

  const filteredFacilities = selectedCategory === 'All'
    ? facilities
    : facilities.filter((f) => (f.category || '').toLowerCase() === selectedCategory.toLowerCase());

  const tabs: { id: Tab; label: string; icon?: any }[] = [
    { id: 'users', label: 'User Management', icon: Users },
    { id: 'announcements', label: 'Announcements', icon: Megaphone },
    { id: 'facilities', label: 'Facilities', icon: Building },
    { id: 'health', label: 'System Health', icon: Activity },
    { id: 'logs', label: 'Activity Logs' },
    { id: 'audit', label: 'Audit Trail', icon: Shield }
  ];

  const KPI = ({ label, value, sub, color }: { label: string; value: any; sub?: string; color?: string }) => (
    <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs">
      <span className="text-xs font-semibold text-slate-600 block mb-1">{label}</span>
      <span className={`text-2xl sm:text-3xl font-black ${color || 'text-slate-900'}`}>{value}</span>
      {sub && <span className="text-[11px] text-slate-600 font-semibold block mt-1">{sub}</span>}
    </div>
  );

  return (
    <div className="w-full min-w-0 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-28">
      {/* Header */}
      <div className="mb-6 pb-6 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-100 text-indigo-700">Admin Console</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${isSuper ? 'bg-purple-100 text-purple-800' : 'bg-indigo-100 text-indigo-800'}`}>
              {isSuper ? 'Super Admin' : 'Admin'}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight mt-1">Administration</h1>
          <p className="text-sm text-slate-600 mt-0.5">User management, announcements, monitored facilities, health and audit trail.</p>
        </div>
        <button
          onClick={requestRefresh}
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold shadow-xs transition cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {banner && (
        <div role={banner.kind==='error' ? 'alert' : 'status'} className={`mb-5 rounded-xl px-4 py-3 text-sm font-medium ${banner.kind === 'error' ? 'bg-rose-50 text-rose-800 border border-rose-200' : 'bg-emerald-50 text-emerald-800 border border-emerald-200'}`}>
          {banner.msg}
        </div>
      )}

      {/* KPIs — real numbers from /admin/metrics (no fabricated values) */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
        <KPI label="Registered Users" value={metrics?.total_users ?? '—'} sub={`${metrics?.admins ?? '—'} admin(s)`} />
        <KPI label="Active Live Trips" value={metrics?.active_live_trips ?? '—'} color="text-blue-600" sub="Live sharing now" />
        <KPI label="SOS Incidents (24h)" value={metrics?.sos_incidents_24h ?? '—'} color="text-red-600" sub={`${metrics?.sos_incidents_total ?? '—'} total`} />
        <KPI label="Seed Facilities" value={metrics?.seed_facilities ?? '—'} sub="Admin list" />
        <KPI label="Published Announcements" value={metrics?.published_announcements ?? '—'} color="text-indigo-600" />
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto border-b border-slate-200 pb-2 mb-6 text-sm font-semibold">
        {tabs.map((t) => (
          <button
            key={t.id} aria-pressed={activeTab===t.id}
            onClick={() => setActiveTab(t.id)}
            className={`px-4 py-2 rounded-xl cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === t.id ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {t.icon && <t.icon className="w-4 h-4" />}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {metricsFailed && <p role="alert" className="mb-4">Summary unavailable. Refresh to try again.</p>}
      {loading && <p role="status">Loading records…</p>}
      {failed===activeTab && <p role="alert">Could not load this section. Refresh to try again.</p>}
      {/* Users */}
      {loaded === activeTab && activeTab === 'users' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">Registered Users</h3>
            <span className="text-xs text-slate-600">{isSuper ? 'Role changes enabled (super admin)' : 'Role changes require super admin'}</span>
          </div>
          <div className="overflow-x-auto" role="region" aria-label="Registered users table" tabIndex={0}>
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-100 text-slate-600 font-semibold uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {!users.length && <tr><td colSpan={5} className="p-4">No registered users.</td></tr>}
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50 transition">
                    <td className="py-3 px-4 font-bold text-slate-900">{u.full_name}</td>
                    <td className="py-3 px-4 font-mono text-slate-600">
                      {u.email}<br /><span className="text-slate-600 text-[10px]">{u.phone}</span>
                    </td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${roleBadge(u.role)}`}>{u.role}</span>
                    </td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${u.status === 'Active' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>{u.status}</span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {u.role !== 'super_admin' && (
                          <button onClick={() => toggleStatus(u)} className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold cursor-pointer">
                            {u.status === 'Suspended' ? 'Activate' : 'Suspend'}
                          </button>
                        )}
                        {isSuper && u.role === 'user' && (
                          <button onClick={() => changeRole(u, 'admin')} className="px-2 py-1 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-semibold cursor-pointer">
                            Make admin
                          </button>
                        )}
                        {isSuper && u.role === 'admin' && (
                          <button onClick={() => changeRole(u, 'user')} className="px-2 py-1 rounded bg-amber-50 hover:bg-amber-100 text-amber-700 text-[11px] font-semibold cursor-pointer">
                            Revoke admin
                          </button>
                        )}
                        {u.role !== 'super_admin' && (
                          <button onClick={() => removeUser(u)} className="px-2 py-1 rounded bg-red-50 hover:bg-red-100 text-red-600 text-[11px] font-semibold cursor-pointer">
                            Delete
                          </button>
                        )}
                        {u.role === 'super_admin' && <span className="text-[10px] text-slate-600 italic">protected</span>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Announcements */}
      {loaded === activeTab && activeTab === 'announcements' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5">
            <h3 className="text-base font-bold text-slate-900 mb-1">New announcement</h3>
            <p className="text-xs text-slate-600 mb-4">
              Saving creates a <strong>draft</strong> and notifies no one. Users are notified only when you <strong>publish</strong>.
            </p>
            <div className="space-y-3">
              <input aria-label="Announcement title"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder="Title (e.g. Road closure near Anna Nagar tonight)"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm focus:bg-white focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
              <textarea aria-label="Announcement message"
                value={draftBody}
                onChange={(e) => setDraftBody(e.target.value)}
                placeholder="Message shown to users…"
                rows={3}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm focus:bg-white focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
              <div className="flex items-center gap-3 flex-wrap">
                <select aria-label="Announcement severity"
                  value={draftSeverity}
                  onChange={(e) => setDraftSeverity(e.target.value)}
                  className="rounded-xl border border-slate-200 text-sm px-3 py-2 bg-slate-50"
                >
                  {SEVERITIES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
                <button onClick={createDraft} className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold transition">
                  Save draft
                </button>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">All announcements</h3>
            </div>
            <div className="divide-y divide-slate-100">
              {announcements.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-600">No announcements yet.</div>
              ) : announcements.map((a) => (
                <div key={a.id} className="p-4 sm:p-5 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${a.status === 'published' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
                        {a.status}
                      </span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-100 text-slate-600">{a.severity}</span>
                      <span className="text-[10px] text-slate-600">by {a.createdBy?.name || 'Admin'}</span>
                    </div>
                    <div className="font-bold text-slate-900 text-sm">{a.title}</div>
                    <div className="text-xs text-slate-600 mt-0.5 whitespace-pre-line">{a.body}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {a.status === 'draft' && (
                      <button onClick={() => publish(a)} className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer">
                        Publish
                      </button>
                    )}
                    <button onClick={() => deleteAnnouncement(a)} className="px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 text-[11px] font-semibold cursor-pointer">
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Facilities */}
      {loaded === activeTab && activeTab === 'facilities' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">Seed Facilities</h3>
              <p className="text-xs text-slate-600 mt-0.5">Nearby uses OpenStreetMap. This administrative list is separate.</p>
            </div>
            <select aria-label="Facility category" value={selectedCategory} onChange={(e) => setSelectedCategory(e.target.value)} className="rounded-xl border border-slate-200 text-xs px-3 py-1.5 bg-slate-50">
              <option value="All">All Categories</option>
              <option value="Police">Police</option>
              <option value="Hospitals">Hospitals</option>
              <option value="Metro">Metro</option>
              <option value="Pharmacies">Pharmacies</option>
              <option value="Petrol Stations">Petrol Stations</option>
            </select>
          </div>
          <div className="overflow-x-auto" role="region" aria-label="Seed facilities table" tabIndex={0}>
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-100 text-slate-600 font-semibold uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">Facility</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Address</th>
                  <th className="py-3 px-4">Phone</th>
                  <th className="py-3 px-4">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {!filteredFacilities.length && <tr><td colSpan={5} className="p-4">No facilities in this category.</td></tr>}
                {filteredFacilities.map((f) => (
                  <tr key={f.id} className="hover:bg-slate-50 transition">
                    <td className="py-3 px-4 font-bold text-slate-900">{f.name}</td>
                    <td className="py-3 px-4"><span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700">{f.category}</span></td>
                    <td className="py-3 px-4 text-slate-600 max-w-xs truncate">{f.address || '—'}</td>
                    <td className="py-3 px-4 font-mono text-slate-600">{f.phone || '—'}</td>
                    <td className="py-3 px-4">
                      <button onClick={() => removeFacility(f.id)} className="px-2 py-1 rounded bg-red-50 hover:bg-red-100 text-red-600 text-[11px] font-semibold cursor-pointer">Remove</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Health — only real, attestable values */}
      {loaded === activeTab && activeTab === 'health' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-6">
          {healthData ? (
            <>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-xs font-semibold text-slate-600 block mb-1">Server Runtime</span>
                  <p className="text-xl font-bold text-slate-800">{healthData.status === 'DEGRADED' ? 'Degraded' : healthData.status === 'HEALTHY' ? 'Online' : 'Status unknown'}</p>
                  <span className="text-[11px] text-slate-600">{healthData.nodejs_version} · {healthData.platform} · {healthData.uptime_seconds}s uptime</span>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-xs font-semibold text-slate-600 block mb-1">Database</span>
                  <p className="text-xl font-bold text-slate-900">{!healthData.database ? 'Status unknown'
                    : !healthData.database.configured ? 'In memory only'
                    : healthData.database.reachable ? 'Connected' : 'Unreachable'}</p>
                  <p className="text-xs text-slate-600">{healthData.services?.database}
                    {healthData.database?.latency_ms != null && ' · ' + healthData.database.latency_ms + ' ms'}</p>
                </div>
                <div className="p-4 rounded-xl bg-blue-50 border border-blue-200">
                  <span className="text-xs font-semibold text-blue-700 block mb-1">Memory (RSS)</span>
                  <p className="text-xl font-bold text-blue-900">{healthData.memory?.rss_mb} MB</p>
                  <span className="text-[11px] text-blue-700">Heap {healthData.memory?.heap_used_mb}/{healthData.memory?.heap_total_mb} MB</span>
                </div>
              </div>
              <div className="p-4 rounded-xl bg-slate-900 text-white font-mono text-xs space-y-1.5">
                <div className="text-emerald-400 font-bold mb-2">Services</div>
                <div>WebSockets: {healthData.services?.websockets}</div>
                <div>Maps engine: {healthData.services?.maps_engine}</div>
                <div>Checked at: {healthData.timestamp}</div>
              </div>
            </>
          ) : (
            <div className="text-center text-sm text-slate-600 py-8">Health data unavailable.</div>
          )}
        </div>
      )}

      {/* Activity logs */}
      {loaded === activeTab && activeTab === 'logs' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-100">
            <h3 className="text-base font-bold text-slate-900">Activity &amp; Telemetry</h3>
          </div>
          <div className="p-4 divide-y divide-slate-100 font-mono text-xs">
            {activityLogs.length === 0 ? (
              <div className="py-6 text-center text-slate-600">No activity logs.</div>
            ) : activityLogs.map((l) => (
              <div key={l.id} className="py-2.5 flex items-start gap-3">
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${
                  l.level === 'CRITICAL' ? 'bg-red-100 text-red-800' : l.level === 'WARN' ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800'
                }`}>{l.level}</span>
                <span className="text-slate-600 shrink-0 text-[11px]">{l.timestamp?.substring(11, 19) || ''}</span>
                <span className="text-slate-800 flex-1">{l.message}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Audit trail — real acting-admin attribution */}
      {loaded === activeTab && activeTab === 'audit' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-100">
            <h3 className="text-base font-bold text-slate-900">Admin Audit Trail</h3>
            <p className="text-xs text-slate-600 mt-0.5">Every administrative action, attributed to the admin who performed it.</p>
          </div>
          <div className="p-4 divide-y divide-slate-100 text-xs">
            {auditLogs.length === 0 ? (
              <div className="py-6 text-center text-slate-600">No audit records yet.</div>
            ) : auditLogs.map((a) => (
              <div key={a.id} className="py-3 flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-slate-900">{a.admin_name}</span>
                    <span className="px-1.5 py-0.5 rounded text-[9px] font-mono uppercase bg-slate-100 text-slate-600">{a.action}</span>
                    {a.target && <span className="text-slate-600">→ {a.target}</span>}
                  </div>
                  <p className="text-slate-600 mt-0.5">{a.details}</p>
                </div>
                <span className="text-slate-600 shrink-0">{a.timestamp?.substring(0, 10)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
