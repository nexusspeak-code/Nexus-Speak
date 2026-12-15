import React, { useEffect, useState, useCallback } from 'react';
import {
  ShieldCheck,
  Users,
  IndianRupee,
  Mic,
  Sparkles,
  RefreshCw,
  ArrowLeft,
  Search,
  CheckCircle2,
  AlertCircle,
  LogOut,
  Receipt,
  Crown,
} from 'lucide-react';
import { supabase } from '../services/supabaseClient';
import { resolveApiBaseUrl } from '../services/billingService';

interface AdminUserRow {
  id: string;
  email: string;
  fullName: string;
  sourceLanguage: string;
  targetLanguage: string;
  createdAt: string;
  plan: 'free' | 'pro' | 'premium';
  unitsRemaining: number;
  totalUnits: number;
  billingPeriod: 'monthly' | 'yearly';
  status: string;
  provider: string;
  expiresAt: string | null;
  resetDate: string;
}

interface AdminOrderRow {
  orderId: string;
  userId: string;
  userEmail: string;
  plan: 'pro' | 'premium';
  billingPeriod: 'monthly' | 'yearly';
  amountInr: number;
  currency: string;
  cfPaymentId: string | null;
  status: string;
  createdAt: string;
  paidAt: string | null;
}

interface AdminOverviewData {
  adminEmail: string;
  stats: {
    totalUsers: number;
    freeUsers: number;
    proUsers: number;
    premiumUsers: number;
    paidOrdersCount: number;
    totalRevenueInr: number;
    recentTranscriptionsCount: number;
    modeBreakdown: { transcribe: number; translate: number; rewrite: number };
  };
  users: AdminUserRow[];
  orders: AdminOrderRow[];
}

interface AdminDashboardProps {
  currentUserEmail: string;
  onBackToApp: () => void;
  onSignOut: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  currentUserEmail,
  onBackToApp,
  onSignOut,
}) => {
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [isForbidden, setIsForbidden] = useState(false);
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [activeTab, setActiveTab] = useState<'users' | 'orders'>('users');
  const [searchQuery, setSearchQuery] = useState('');
  const [planFilter, setPlanFilter] = useState<'all' | 'free' | 'pro' | 'premium'>('all');
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState('');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    setIsForbidden(false);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) {
        setErrorMsg('Please sign in with your Admin account.');
        return;
      }

      const apiBase = resolveApiBaseUrl();
      const res = await fetch(`${apiBase}/api/admin-overview`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
      });

      const raw = await res.text();
      let json: any = {};
      try {
        json = raw ? JSON.parse(raw) : {};
      } catch {
        json = {};
      }

      if (res.status === 403) {
        setIsForbidden(true);
        setErrorMsg(json?.error || 'Access denied. Only authorized Admin emails can view this panel.');
        return;
      }

      if (!res.ok) {
        setErrorMsg(json?.error || `Failed to load admin overview (HTTP ${res.status})`);
        return;
      }

      setData(json as AdminOverviewData);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to connect to Admin API.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleUpdateUserPlan = async (
    userId: string,
    plan: 'free' | 'pro' | 'premium',
    billingPeriod: 'monthly' | 'yearly' = 'monthly'
  ) => {
    setUpdatingUserId(userId);
    setErrorMsg('');
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) {
        throw new Error('Session expired. Please sign in again.');
      }

      const apiBase = resolveApiBaseUrl();
      const res = await fetch(`${apiBase}/api/admin-update-subscription`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ userId, plan, billingPeriod }),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || 'Failed to update subscription');
      }

      setToastMsg(`Updated plan to ${plan.toUpperCase()} (${billingPeriod})`);
      setTimeout(() => setToastMsg(''), 3000);
      await loadOverview();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Update failed.');
    } finally {
      setUpdatingUserId(null);
    }
  };

  if (isForbidden) {
    return (
      <div
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
        }}
      >
        <div
          className="nexus-card"
          style={{
            maxWidth: '420px',
            width: '100%',
            padding: '24px',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
          }}
        >
          <AlertCircle size={36} style={{ color: '#fb7185', margin: '0 auto' }} />
          <h2 style={{ fontSize: '20px' }}>403 — Admin Access Required</h2>
          <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            Signed in as <strong>{currentUserEmail}</strong>. Only authorized Admin accounts can manage Nexus Speak.
          </p>
          <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
            <button
              type="button"
              onClick={onBackToApp}
              style={{
                padding: '10px 16px',
                borderRadius: 'var(--radius-full)',
                background: 'var(--grad-primary)',
                color: '#ffffff',
                fontWeight: 700,
                fontSize: '13px',
              }}
            >
              Back to App
            </button>
            <button
              type="button"
              onClick={onSignOut}
              style={{
                padding: '10px 16px',
                borderRadius: 'var(--radius-full)',
                background: 'var(--bg-muted)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-primary)',
                fontWeight: 600,
                fontSize: '13px',
              }}
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const filteredUsers = (data?.users || []).filter((u) => {
    const matchesPlan = planFilter === 'all' || u.plan === planFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      u.email.toLowerCase().includes(q) ||
      u.fullName.toLowerCase().includes(q);
    return matchesPlan && matchesQuery;
  });

  const filteredOrders = (data?.orders || []).filter((o) => {
    const q = searchQuery.trim().toLowerCase();
    return (
      !q ||
      o.userEmail.toLowerCase().includes(q) ||
      o.orderId.toLowerCase().includes(q)
    );
  });

  return (
    <div
      style={{
        flex: 1,
        width: '100%',
        maxWidth: '1120px',
        margin: '0 auto',
        padding: '18px 18px 40px',
        display: 'flex',
        flexDirection: 'column',
        gap: '16px',
        overflowY: 'auto',
      }}
    >
      {toastMsg && (
        <div className="toast-notice">
          <CheckCircle2 size={15} style={{ color: 'var(--accent-emerald)' }} />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Top Admin Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <img
            src="./logo.png"
            alt="Nexus Speak"
            style={{ width: '36px', height: '36px', borderRadius: '10px', objectFit: 'cover' }}
          />
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h1 style={{ fontSize: '18px', fontWeight: 800 }}>Nexus Speak Admin</h1>
              <span
                style={{
                  fontSize: '10px',
                  fontWeight: 800,
                  padding: '2px 8px',
                  borderRadius: 'var(--radius-full)',
                  background: 'rgba(16, 185, 129, 0.14)',
                  color: 'var(--accent-emerald)',
                  border: '1px solid rgba(16, 185, 129, 0.3)',
                }}
              >
                ADMIN
              </span>
            </div>
            <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
              {data?.adminEmail || currentUserEmail}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => void loadOverview()}
            disabled={loading}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 12px',
              borderRadius: 'var(--radius-full)',
              background: 'var(--bg-surface-elevated)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-primary)',
              fontSize: '12px',
              fontWeight: 600,
            }}
          >
            <RefreshCw size={13} />
            <span>{loading ? 'Refreshing...' : 'Refresh'}</span>
          </button>

          <button
            type="button"
            onClick={onBackToApp}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: 'var(--radius-full)',
              background: 'var(--grad-primary)',
              color: '#ffffff',
              fontSize: '12px',
              fontWeight: 700,
            }}
          >
            <ArrowLeft size={13} />
            <span>Voice Studio</span>
          </button>

          <button
            type="button"
            onClick={onSignOut}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '8px 12px',
              borderRadius: 'var(--radius-full)',
              background: 'var(--bg-muted)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-secondary)',
              fontSize: '12px',
              fontWeight: 600,
            }}
          >
            <LogOut size={13} />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          className="nexus-card"
          style={{
            padding: '12px 14px',
            border: '1px solid rgba(244, 63, 94, 0.45)',
            background: 'rgba(244, 63, 94, 0.08)',
            color: '#fda4af',
            fontSize: '12.5px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <AlertCircle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* KPI Cards */}
      {data && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: '12px',
          }}
        >
          <div className="nexus-card" style={{ padding: '14px', background: 'var(--bg-surface-elevated)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: '11.5px', fontWeight: 700 }}>
              <span>TOTAL USERS</span>
              <Users size={15} style={{ color: '#818cf8' }} />
            </div>
            <div style={{ fontSize: '24px', fontWeight: 800, marginTop: '4px' }}>{data.stats.totalUsers}</div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
              Free: {data.stats.freeUsers} • Pro: {data.stats.proUsers} • Prem: {data.stats.premiumUsers}
            </div>
          </div>

          <div className="nexus-card" style={{ padding: '14px', background: 'var(--bg-surface-elevated)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: '11.5px', fontWeight: 700 }}>
              <span>PAID SUBSCRIBERS</span>
              <Crown size={15} style={{ color: 'var(--accent-emerald)' }} />
            </div>
            <div style={{ fontSize: '24px', fontWeight: 800, marginTop: '4px', color: 'var(--accent-emerald)' }}>
              {data.stats.proUsers + data.stats.premiumUsers}
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
              Active Pro &amp; Premium plans
            </div>
          </div>

          <div className="nexus-card" style={{ padding: '14px', background: 'var(--bg-surface-elevated)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: '11.5px', fontWeight: 700 }}>
              <span>CASHFREE REVENUE</span>
              <IndianRupee size={15} style={{ color: '#fbbf24' }} />
            </div>
            <div style={{ fontSize: '24px', fontWeight: 800, marginTop: '4px' }}>
              ₹{data.stats.totalRevenueInr.toLocaleString('en-IN')}
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
              {data.stats.paidOrdersCount} paid orders
            </div>
          </div>

          <div className="nexus-card" style={{ padding: '14px', background: 'var(--bg-surface-elevated)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: '11.5px', fontWeight: 700 }}>
              <span>VOICE ACTIVITY</span>
              <Mic size={15} style={{ color: '#c084fc' }} />
            </div>
            <div style={{ fontSize: '24px', fontWeight: 800, marginTop: '4px' }}>
              {data.stats.recentTranscriptionsCount}
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
              Trans: {data.stats.modeBreakdown.translate} • STT: {data.stats.modeBreakdown.transcribe} • AI: {data.stats.modeBreakdown.rewrite}
            </div>
          </div>
        </div>
      )}

      {/* Tabs + Search Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            type="button"
            onClick={() => setActiveTab('users')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: 'var(--radius-full)',
              fontSize: '12.5px',
              fontWeight: 700,
              background: activeTab === 'users' ? 'var(--grad-primary)' : 'var(--bg-surface-elevated)',
              color: activeTab === 'users' ? '#ffffff' : 'var(--text-secondary)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <Users size={14} />
            <span>Users &amp; Plans ({filteredUsers.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('orders')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: 'var(--radius-full)',
              fontSize: '12.5px',
              fontWeight: 700,
              background: activeTab === 'orders' ? 'var(--grad-primary)' : 'var(--bg-surface-elevated)',
              color: activeTab === 'orders' ? '#ffffff' : 'var(--text-secondary)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <Receipt size={14} />
            <span>Cashfree Orders ({filteredOrders.length})</span>
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: '1 1 240px', maxWidth: '420px' }}>
          <div className="auth-input-box" style={{ flex: 1, padding: '7px 12px' }}>
            <Search size={14} style={{ color: 'var(--text-muted)' }} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={activeTab === 'users' ? 'Search email or name...' : 'Search email or order ID...'}
              style={{ flex: 1, background: 'transparent', border: 'none', fontSize: '12.5px' }}
            />
          </div>

          {activeTab === 'users' && (
            <select
              value={planFilter}
              onChange={(e) => setPlanFilter(e.target.value as any)}
              style={{
                padding: '8px 10px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-surface-elevated)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-primary)',
                fontSize: '12px',
                fontWeight: 600,
              }}
            >
              <option value="all">All Plans</option>
              <option value="free">Free</option>
              <option value="pro">Pro</option>
              <option value="premium">Premium</option>
            </select>
          )}
        </div>
      </div>

      {/* Content Area */}
      {loading && !data ? (
        <div className="nexus-card" style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
          Loading Admin Overview...
        </div>
      ) : activeTab === 'users' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {filteredUsers.length === 0 ? (
            <div className="nexus-card" style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
              No matching users found.
            </div>
          ) : (
            filteredUsers.map((u) => {
              const isBusy = updatingUserId === u.id;
              return (
                <div
                  key={u.id}
                  className="nexus-card"
                  style={{
                    padding: '14px 16px',
                    background: 'var(--bg-surface-elevated)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ minWidth: '220px', flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: '13.5px', color: 'var(--text-primary)' }}>{u.email}</strong>
                      <span
                        style={{
                          fontSize: '10px',
                          fontWeight: 800,
                          padding: '2px 8px',
                          borderRadius: 'var(--radius-full)',
                          textTransform: 'uppercase',
                          background:
                            u.plan === 'premium'
                              ? 'rgba(16, 185, 129, 0.16)'
                              : u.plan === 'pro'
                              ? 'rgba(99, 102, 241, 0.18)'
                              : 'var(--bg-muted)',
                          color:
                            u.plan === 'premium'
                              ? 'var(--accent-emerald)'
                              : u.plan === 'pro'
                              ? '#818cf8'
                              : 'var(--text-secondary)',
                        }}
                      >
                        {u.plan}
                      </span>
                    </div>
                    <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '3px' }}>
                      {u.fullName} • {u.plan === 'premium' ? 'Unlimited' : `${u.unitsRemaining}/${u.totalUnits} credits`} •{' '}
                      {u.resetDate} • Provider: {u.provider}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleUpdateUserPlan(u.id, 'free', 'monthly')}
                      style={{
                        padding: '6px 10px',
                        borderRadius: 'var(--radius-full)',
                        background: u.plan === 'free' ? 'var(--accent-primary)' : 'var(--bg-muted)',
                        color: u.plan === 'free' ? '#ffffff' : 'var(--text-secondary)',
                        fontSize: '11px',
                        fontWeight: 700,
                      }}
                    >
                      Free (50)
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleUpdateUserPlan(u.id, 'pro', 'monthly')}
                      style={{
                        padding: '6px 10px',
                        borderRadius: 'var(--radius-full)',
                        background: u.plan === 'pro' ? 'var(--accent-primary)' : 'var(--bg-muted)',
                        color: u.plan === 'pro' ? '#ffffff' : 'var(--text-secondary)',
                        fontSize: '11px',
                        fontWeight: 700,
                      }}
                    >
                      Pro (30d)
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleUpdateUserPlan(u.id, 'premium', 'monthly')}
                      style={{
                        padding: '6px 10px',
                        borderRadius: 'var(--radius-full)',
                        background: u.plan === 'premium' ? 'var(--accent-emerald)' : 'var(--bg-muted)',
                        color: u.plan === 'premium' ? '#ffffff' : 'var(--text-secondary)',
                        fontSize: '11px',
                        fontWeight: 700,
                      }}
                    >
                      Premium (30d)
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleUpdateUserPlan(u.id, 'premium', 'yearly')}
                      style={{
                        padding: '6px 10px',
                        borderRadius: 'var(--radius-full)',
                        background: 'var(--bg-muted)',
                        border: '1px solid var(--border-subtle)',
                        color: 'var(--text-primary)',
                        fontSize: '11px',
                        fontWeight: 700,
                      }}
                    >
                      <Sparkles size={11} style={{ display: 'inline', marginRight: '3px' }} />
                      1Yr
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {filteredOrders.length === 0 ? (
            <div className="nexus-card" style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
              No payment orders recorded yet.
            </div>
          ) : (
            filteredOrders.map((ord) => {
              const isPaid = ord.status === 'PAID';
              const isFailed = ord.status === 'FAILED' || ord.status === 'EXPIRED' || ord.status === 'TERMINATED';
              return (
                <div
                  key={ord.orderId}
                  className="nexus-card"
                  style={{
                    padding: '14px 16px',
                    background: 'var(--bg-surface-elevated)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>
                      {ord.userEmail} — {ord.plan.toUpperCase()} ({ord.billingPeriod})
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px', fontFamily: 'monospace' }}>
                      {ord.orderId} {ord.cfPaymentId ? `• CF #${ord.cfPaymentId}` : ''}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                      {new Date(ord.paidAt || ord.createdAt).toLocaleString('en-IN')}
                    </div>
                  </div>

                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '15px', fontWeight: 800 }}>₹{ord.amountInr}</div>
                    <span
                      style={{
                        display: 'inline-block',
                        fontSize: '10px',
                        fontWeight: 800,
                        padding: '2px 8px',
                        borderRadius: 'var(--radius-full)',
                        background: isPaid
                          ? 'rgba(16, 185, 129, 0.16)'
                          : isFailed
                          ? 'rgba(244, 63, 94, 0.15)'
                          : 'rgba(245, 158, 11, 0.15)',
                        color: isPaid ? 'var(--accent-emerald)' : isFailed ? '#fb7185' : '#fbbf24',
                      }}
                    >
                      {ord.status}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Security footer */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', fontSize: '11px', color: 'var(--text-muted)', paddingTop: '8px' }}>
        <ShieldCheck size={13} style={{ color: 'var(--accent-emerald)' }} />
        <span>Protected by Supabase JWT + Vercel ADMIN_EMAILS Server Verification</span>
      </div>
    </div>
  );
};
