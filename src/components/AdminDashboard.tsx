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
  Download,
  PlusCircle,
  Ban,
  BarChart3,
  History,
  Wrench,
  X,
  Eye,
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
  transcriptionsCount?: number;
  lastActiveAt?: string;
}

interface AdminAuditRow {
  id: string;
  adminEmail: string;
  action: string;
  targetUserId: string | null;
  targetEmail: string | null;
  details: Record<string, any>;
  createdAt: string;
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
    suspendedUsersCount?: number;
    expiringSoonCount?: number;
    modeBreakdown: { transcribe: number; translate: number; rewrite: number };
    topLanguages?: Array<{ language: string; count: number }>;
    dailyRevenue?: Array<{ date: string; amountInr: number; count: number }>;
  };
  users: AdminUserRow[];
  orders: AdminOrderRow[];
  auditLogs?: AdminAuditRow[];
  maintenanceMode?: {
    enabled: boolean;
    message: string;
    updatedBy?: string | null;
    updatedAt?: string | null;
  };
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
  const [activeTab, setActiveTab] = useState<'users' | 'orders' | 'audit'>('users');
  const [searchQuery, setSearchQuery] = useState('');
  const [planFilter, setPlanFilter] = useState<'all' | 'free' | 'pro' | 'premium' | 'expiring' | 'suspended' | 'power'>('all');
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | 'PAID' | 'PENDING' | 'FAILED'>('all');
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);
  const [verifyingOrderId, setVerifyingOrderId] = useState<string | null>(null);
  const [selectedUser, setSelectedUser] = useState<AdminUserRow | null>(null);
  const [maintenanceEnabled, setMaintenanceEnabled] = useState(false);
  const [maintenanceMessage, setMaintenanceMessage] = useState('Server upgrade in progress. We will be back shortly.');
  const [savingMaintenance, setSavingMaintenance] = useState(false);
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
      if (json?.maintenanceMode) {
        setMaintenanceEnabled(Boolean(json.maintenanceMode.enabled));
        if (json.maintenanceMode.message) {
          setMaintenanceMessage(String(json.maintenanceMode.message));
        }
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to connect to Admin API.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3000);
  };

  const callAdminSubscriptionApi = async (
    userId: string,
    payload: Record<string, unknown>,
    successMsg: string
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
        body: JSON.stringify({ userId, ...payload }),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || 'Failed to update subscription');
      }

      showToast(successMsg);
      await loadOverview();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Update failed.');
    } finally {
      setUpdatingUserId(null);
    }
  };

  const handleUpdateUserPlan = (
    userId: string,
    targetEmail: string,
    plan: 'free' | 'pro' | 'premium',
    billingPeriod: 'monthly' | 'yearly' = 'monthly'
  ) =>
    callAdminSubscriptionApi(
      userId,
      { action: 'set_plan', targetEmail, plan, billingPeriod },
      `Updated plan to ${plan.toUpperCase()} (${billingPeriod})`
    );

  const handleAddBonusUnits = (userId: string, targetEmail: string, bonusUnits: number) =>
    callAdminSubscriptionApi(
      userId,
      { action: 'add_bonus', targetEmail, bonusUnits },
      `Added +${bonusUnits} bonus credits`
    );

  const handleToggleSuspend = (userId: string, targetEmail: string, currentlySuspended: boolean) => {
    const nextStatus = currentlySuspended ? 'active' : 'suspended';
    return callAdminSubscriptionApi(
      userId,
      { action: 'set_status', targetEmail, status: nextStatus },
      currentlySuspended ? 'User reactivated' : 'User suspended'
    );
  };

  const handleSaveMaintenance = async (nextEnabled: boolean) => {
    setSavingMaintenance(true);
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
        body: JSON.stringify({
          action: 'set_maintenance',
          enabled: nextEnabled,
          message: maintenanceMessage,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || 'Failed to update maintenance mode');
      }
      setMaintenanceEnabled(nextEnabled);
      showToast(nextEnabled ? 'Maintenance Mode enabled' : 'Maintenance Mode disabled');
      await loadOverview();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update maintenance mode.');
    } finally {
      setSavingMaintenance(false);
    }
  };

  const handleVerifyOrder = async (orderId: string) => {
    setVerifyingOrderId(orderId);
    setErrorMsg('');
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) {
        throw new Error('Session expired. Please sign in again.');
      }
      const apiBase = resolveApiBaseUrl();
      const res = await fetch(`${apiBase}/api/cashfree-verify-order`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ orderId }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || 'Failed to verify order');
      }
      showToast(json.paid ? `Order ${orderId} verified as PAID & activated!` : `Order status: ${json.status}`);
      await loadOverview();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Order verification failed.');
    } finally {
      setVerifyingOrderId(null);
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

  const filteredUsers = (data?.users || [])
    .filter((u) => {
      const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
      const isExpiringSoon =
        (u.plan === 'pro' || u.plan === 'premium') &&
        Boolean(u.expiresAt) &&
        new Date(u.expiresAt as string).getTime() - Date.now() <= sevenDaysMs &&
        new Date(u.expiresAt as string).getTime() > Date.now();

      const matchesPlan =
        planFilter === 'all' ||
        planFilter === 'power' ||
        (planFilter === 'suspended' ? u.status === 'suspended' : planFilter === 'expiring' ? isExpiringSoon : u.plan === planFilter);
      const q = searchQuery.trim().toLowerCase();
      const matchesQuery =
        !q ||
        u.email.toLowerCase().includes(q) ||
        u.fullName.toLowerCase().includes(q);
      return matchesPlan && matchesQuery;
    })
    .sort((a, b) =>
      planFilter === 'power'
        ? (b.transcriptionsCount || 0) - (a.transcriptionsCount || 0)
        : 0
    );

  const filteredAuditLogs = (data?.auditLogs || []).filter((log) => {
    const q = searchQuery.trim().toLowerCase();
    return (
      !q ||
      log.adminEmail.toLowerCase().includes(q) ||
      log.action.toLowerCase().includes(q) ||
      (log.targetEmail || '').toLowerCase().includes(q)
    );
  });

  const filteredOrders = (data?.orders || []).filter((o) => {
    const isFailed = o.status === 'FAILED' || o.status === 'EXPIRED' || o.status === 'TERMINATED';
    const matchesStatus =
      orderStatusFilter === 'all' ||
      (orderStatusFilter === 'PAID'
        ? o.status === 'PAID'
        : orderStatusFilter === 'FAILED'
        ? isFailed
        : o.status !== 'PAID' && !isFailed);
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      o.userEmail.toLowerCase().includes(q) ||
      o.orderId.toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  const handleExportCsv = () => {
    const escapeCell = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    let rows: string[][] = [];
    let filename = 'nexus-speak-export.csv';

    if (activeTab === 'users') {
      filename = `nexus-speak-users-${new Date().toISOString().slice(0, 10)}.csv`;
      rows = [
        ['Email', 'Name', 'Plan', 'Status', 'Credits Remaining', 'Total Credits', 'Provider', 'Reset / Expiry', 'Created At'],
        ...filteredUsers.map((u) => [
          u.email,
          u.fullName,
          u.plan,
          u.status,
          String(u.unitsRemaining),
          String(u.totalUnits),
          u.provider,
          u.resetDate,
          u.createdAt,
        ]),
      ];
    } else {
      filename = `nexus-speak-orders-${new Date().toISOString().slice(0, 10)}.csv`;
      rows = [
        ['Order ID', 'User Email', 'Plan', 'Billing Period', 'Amount INR', 'Status', 'CF Payment ID', 'Created At', 'Paid At'],
        ...filteredOrders.map((o) => [
          o.orderId,
          o.userEmail,
          o.plan,
          o.billingPeriod,
          String(o.amountInr),
          o.status,
          o.cfPaymentId || '',
          o.createdAt,
          o.paidAt || '',
        ]),
      ];
    }

    const csv = rows.map((r) => r.map(escapeCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${rows.length - 1} rows to CSV`);
  };

  return (
    <div
      className="hide-scrollbar"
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

      {/* Maintenance Mode Control Bar */}
      {data && (
        <div
          className="nexus-card"
          style={{
            padding: '12px 14px',
            background: maintenanceEnabled ? 'rgba(244, 63, 94, 0.08)' : 'var(--bg-surface-elevated)',
            border: maintenanceEnabled ? '1px solid rgba(244, 63, 94, 0.35)' : '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: '1 1 260px' }}>
            <Wrench size={15} style={{ color: maintenanceEnabled ? '#fb7185' : '#818cf8', flexShrink: 0 }} />
            <span style={{ fontSize: '12px', fontWeight: 700, whiteSpace: 'nowrap' }}>
              Maintenance Mode:
            </span>
            <input
              type="text"
              value={maintenanceMessage}
              onChange={(e) => setMaintenanceMessage(e.target.value)}
              placeholder="Maintenance notice message..."
              style={{
                flex: 1,
                minWidth: '160px',
                padding: '6px 10px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-muted)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-primary)',
                fontSize: '12px',
              }}
            />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              disabled={savingMaintenance}
              onClick={() => void handleSaveMaintenance(maintenanceEnabled)}
              style={{
                padding: '6px 11px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-muted)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-primary)',
                fontSize: '11.5px',
                fontWeight: 600,
              }}
            >
              Save Msg
            </button>
            <button
              type="button"
              disabled={savingMaintenance}
              onClick={() => void handleSaveMaintenance(!maintenanceEnabled)}
              style={{
                padding: '6px 13px',
                borderRadius: 'var(--radius-full)',
                background: maintenanceEnabled ? '#f43f5e' : 'var(--accent-emerald)',
                color: '#ffffff',
                fontSize: '11.5px',
                fontWeight: 800,
              }}
            >
              {savingMaintenance ? 'Saving...' : maintenanceEnabled ? 'ON (Turn Off)' : 'OFF (Turn On)'}
            </button>
          </div>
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

      {/* Visual Analytics Bars (Modes, Top Languages, 7-Day Revenue) */}
      {data && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: '12px',
          }}
        >
          {/* Mode Breakdown Bars */}
          <div className="nexus-card" style={{ padding: '14px', background: 'var(--bg-surface-elevated)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '11.5px', fontWeight: 700, color: 'var(--text-muted)' }}>
              <span>FEATURE USAGE BREAKDOWN</span>
              <BarChart3 size={14} style={{ color: '#818cf8' }} />
            </div>
            {(['translate', 'transcribe', 'rewrite'] as const).map((modeKey) => {
              const total = Math.max(1, data.stats.recentTranscriptionsCount);
              const val = data.stats.modeBreakdown[modeKey];
              const pct = Math.round((val / total) * 100);
              const barColor = modeKey === 'translate' ? '#818cf8' : modeKey === 'transcribe' ? 'var(--accent-emerald)' : '#c084fc';
              return (
                <div key={modeKey} style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px' }}>
                    <span style={{ textTransform: 'capitalize', fontWeight: 600 }}>{modeKey}</span>
                    <span style={{ color: 'var(--text-muted)' }}>{val} ({pct}%)</span>
                  </div>
                  <div style={{ height: '6px', borderRadius: '99px', background: 'var(--bg-muted)', overflow: 'hidden' }}>
                    <div style={{ width: `${pct}%`, height: '100%', background: barColor, borderRadius: '99px' }} />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Top Languages */}
          <div className="nexus-card" style={{ padding: '14px', background: 'var(--bg-surface-elevated)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '11.5px', fontWeight: 700, color: 'var(--text-muted)' }}>
              <span>TOP SPOKEN LANGUAGES</span>
              <Mic size={14} style={{ color: 'var(--accent-emerald)' }} />
            </div>
            {(data.stats.topLanguages || []).length === 0 ? (
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>No voice activity recorded yet.</div>
            ) : (
              (data.stats.topLanguages || []).map((item) => {
                const maxLang = Math.max(1, data.stats.topLanguages?.[0]?.count || 1);
                const pct = Math.round((item.count / maxLang) * 100);
                return (
                  <div key={item.language} style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px' }}>
                      <span style={{ fontWeight: 600 }}>{item.language}</span>
                      <span style={{ color: 'var(--text-muted)' }}>{item.count}</span>
                    </div>
                    <div style={{ height: '6px', borderRadius: '99px', background: 'var(--bg-muted)', overflow: 'hidden' }}>
                      <div style={{ width: `${pct}%`, height: '100%', background: 'var(--accent-emerald)', borderRadius: '99px' }} />
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* 7-Day Revenue Trend */}
          <div className="nexus-card" style={{ padding: '14px', background: 'var(--bg-surface-elevated)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '11.5px', fontWeight: 700, color: 'var(--text-muted)' }}>
              <span>LAST 7 DAYS REVENUE (INR)</span>
              <IndianRupee size={14} style={{ color: '#fbbf24' }} />
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: '6px', height: '74px', paddingTop: '6px' }}>
              {(data.stats.dailyRevenue || []).map((d) => {
                const maxRev = Math.max(1, ...(data.stats.dailyRevenue || []).map((x) => x.amountInr));
                const hPct = d.amountInr > 0 ? Math.max(14, Math.round((d.amountInr / maxRev) * 100)) : 6;
                return (
                  <div key={d.date} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', height: '100%', justifyContent: 'flex-end' }}>
                    <div
                      title={`${d.date}: ₹${d.amountInr} (${d.count} orders)`}
                      style={{
                        width: '100%',
                        height: `${hPct}%`,
                        borderRadius: '4px',
                        background: d.amountInr > 0 ? '#fbbf24' : 'var(--bg-muted)',
                      }}
                    />
                    <span style={{ fontSize: '9.5px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{d.date.split(' ')[0]}</span>
                  </div>
                );
              })}
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              Expiring soon (7d): <strong>{data.stats.expiringSoonCount || 0}</strong> • Suspended: <strong>{data.stats.suspendedUsersCount || 0}</strong>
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

          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: 'var(--radius-full)',
              fontSize: '12.5px',
              fontWeight: 700,
              background: activeTab === 'audit' ? 'var(--grad-primary)' : 'var(--bg-surface-elevated)',
              color: activeTab === 'audit' ? '#ffffff' : 'var(--text-secondary)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <History size={14} />
            <span>Audit Log ({filteredAuditLogs.length})</span>
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: '1 1 240px', maxWidth: '420px' }}>
          <div className="auth-input-box" style={{ flex: 1, padding: '7px 12px' }}>
            <Search size={14} style={{ color: 'var(--text-muted)' }} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                activeTab === 'users'
                  ? 'Search email or name...'
                  : activeTab === 'orders'
                  ? 'Search email or order ID...'
                  : 'Search admin, action or email...'
              }
              style={{ flex: 1, background: 'transparent', border: 'none', fontSize: '12.5px' }}
            />
          </div>

          {activeTab === 'users' ? (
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
              <option value="power">Top Active (Power)</option>
              <option value="free">Free</option>
              <option value="pro">Pro</option>
              <option value="premium">Premium</option>
              <option value="expiring">Expiring (7d)</option>
              <option value="suspended">Suspended</option>
            </select>
          ) : activeTab === 'orders' ? (
            <select
              value={orderStatusFilter}
              onChange={(e) => setOrderStatusFilter(e.target.value as any)}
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
              <option value="all">All Status</option>
              <option value="PAID">PAID</option>
              <option value="PENDING">PENDING</option>
              <option value="FAILED">FAILED</option>
            </select>
          ) : null}

          <button
            type="button"
            onClick={handleExportCsv}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '8px 11px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-surface-elevated)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-primary)',
              fontSize: '12px',
              fontWeight: 600,
              whiteSpace: 'nowrap',
            }}
          >
            <Download size={13} />
            <span>CSV</span>
          </button>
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
                      {u.status === 'suspended' && (
                        <span
                          style={{
                            fontSize: '10px',
                            fontWeight: 800,
                            padding: '2px 8px',
                            borderRadius: 'var(--radius-full)',
                            background: 'rgba(244, 63, 94, 0.16)',
                            color: '#fb7185',
                          }}
                        >
                          SUSPENDED
                        </span>
                      )}
                      <span
                        style={{
                          fontSize: '10px',
                          fontWeight: 700,
                          padding: '2px 7px',
                          borderRadius: 'var(--radius-full)',
                          background: 'var(--bg-muted)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        {u.transcriptionsCount || 0} uses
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
                      onClick={() => setSelectedUser(u)}
                      title="View user activity & orders"
                      style={{
                        padding: '6px 9px',
                        borderRadius: 'var(--radius-full)',
                        background: 'var(--bg-muted)',
                        border: '1px solid var(--border-subtle)',
                        color: 'var(--text-primary)',
                        fontSize: '11px',
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <Eye size={11} />
                      Details
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleUpdateUserPlan(u.id, u.email, 'free', 'monthly')}
                      style={{
                        padding: '6px 10px',
                        borderRadius: 'var(--radius-full)',
                        background: u.plan === 'free' ? 'var(--accent-primary)' : 'var(--bg-muted)',
                        color: u.plan === 'free' ? '#ffffff' : 'var(--text-secondary)',
                        fontSize: '11px',
                        fontWeight: 700,
                      }}
                    >
                      Free (15)
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleUpdateUserPlan(u.id, u.email, 'pro', 'monthly')}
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
                      onClick={() => void handleUpdateUserPlan(u.id, u.email, 'premium', 'monthly')}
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
                      onClick={() => void handleUpdateUserPlan(u.id, u.email, 'premium', 'yearly')}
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
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleAddBonusUnits(u.id, u.email, 25)}
                      title="Add +25 bonus units"
                      style={{
                        padding: '6px 9px',
                        borderRadius: 'var(--radius-full)',
                        background: 'rgba(16, 185, 129, 0.12)',
                        border: '1px solid rgba(16, 185, 129, 0.35)',
                        color: 'var(--accent-emerald)',
                        fontSize: '11px',
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '3px',
                      }}
                    >
                      <PlusCircle size={11} />
                      25
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleAddBonusUnits(u.id, u.email, 50)}
                      title="Add +50 bonus units"
                      style={{
                        padding: '6px 9px',
                        borderRadius: 'var(--radius-full)',
                        background: 'rgba(16, 185, 129, 0.12)',
                        border: '1px solid rgba(16, 185, 129, 0.35)',
                        color: 'var(--accent-emerald)',
                        fontSize: '11px',
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '3px',
                      }}
                    >
                      <PlusCircle size={11} />
                      50
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleToggleSuspend(u.id, u.email, u.status === 'suspended')}
                      title={u.status === 'suspended' ? 'Reactivate user' : 'Suspend user'}
                      style={{
                        padding: '6px 9px',
                        borderRadius: 'var(--radius-full)',
                        background: u.status === 'suspended' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(244, 63, 94, 0.12)',
                        border: u.status === 'suspended' ? '1px solid rgba(16, 185, 129, 0.35)' : '1px solid rgba(244, 63, 94, 0.35)',
                        color: u.status === 'suspended' ? 'var(--accent-emerald)' : '#fb7185',
                        fontSize: '11px',
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '3px',
                      }}
                    >
                      <Ban size={11} />
                      {u.status === 'suspended' ? 'Unblock' : 'Block'}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : activeTab === 'orders' ? (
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

                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    {!isPaid && (
                      <button
                        type="button"
                        disabled={verifyingOrderId === ord.orderId}
                        onClick={() => void handleVerifyOrder(ord.orderId)}
                        style={{
                          padding: '6px 10px',
                          borderRadius: 'var(--radius-full)',
                          background: 'rgba(99, 102, 241, 0.14)',
                          border: '1px solid rgba(99, 102, 241, 0.35)',
                          color: '#818cf8',
                          fontSize: '11px',
                          fontWeight: 700,
                        }}
                      >
                        {verifyingOrderId === ord.orderId ? 'Checking...' : 'Verify'}
                      </button>
                    )}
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
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {filteredAuditLogs.length === 0 ? (
            <div className="nexus-card" style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
              No admin audit events logged yet.
            </div>
          ) : (
            filteredAuditLogs.map((log) => (
              <div
                key={log.id}
                className="nexus-card"
                style={{
                  padding: '12px 16px',
                  background: 'var(--bg-surface-elevated)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span
                      style={{
                        fontSize: '10px',
                        fontWeight: 800,
                        padding: '2px 8px',
                        borderRadius: 'var(--radius-full)',
                        textTransform: 'uppercase',
                        background: 'rgba(99, 102, 241, 0.16)',
                        color: '#818cf8',
                      }}
                    >
                      {log.action.replace(/_/g, ' ')}
                    </span>
                    <strong style={{ fontSize: '12.5px' }}>{log.adminEmail}</strong>
                    {log.targetEmail && (
                      <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>→ {log.targetEmail}</span>
                    )}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '3px', fontFamily: 'monospace' }}>
                    {JSON.stringify(log.details)}
                  </div>
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  {new Date(log.createdAt).toLocaleString('en-IN')}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* User Activity Drawer / Modal */}
      {selectedUser && (
        <div
          onClick={() => setSelectedUser(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(2, 6, 23, 0.68)',
            backdropFilter: 'blur(4px)',
            zIndex: 60,
            display: 'flex',
            justifyContent: 'flex-end',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="hide-scrollbar"
            style={{
              width: '100%',
              maxWidth: '420px',
              height: '100%',
              background: 'var(--bg-surface)',
              borderLeft: '1px solid var(--border-subtle)',
              padding: '20px',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <h3 style={{ fontSize: '16px', fontWeight: 800 }}>{selectedUser.fullName}</h3>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{selectedUser.email}</div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                style={{
                  padding: '6px',
                  borderRadius: 'var(--radius-full)',
                  background: 'var(--bg-muted)',
                  color: 'var(--text-primary)',
                }}
              >
                <X size={16} />
              </button>
            </div>

            <div className="nexus-card" style={{ padding: '14px', background: 'var(--bg-surface-elevated)', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', fontSize: '12px' }}>
              <div>
                <div style={{ color: 'var(--text-muted)', fontSize: '10.5px' }}>PLAN &amp; STATUS</div>
                <strong style={{ textTransform: 'uppercase' }}>{selectedUser.plan} ({selectedUser.status})</strong>
              </div>
              <div>
                <div style={{ color: 'var(--text-muted)', fontSize: '10.5px' }}>CREDITS</div>
                <strong>{selectedUser.plan === 'premium' ? 'Unlimited' : `${selectedUser.unitsRemaining}/${selectedUser.totalUnits}`}</strong>
              </div>
              <div>
                <div style={{ color: 'var(--text-muted)', fontSize: '10.5px' }}>VOICE USES</div>
                <strong>{selectedUser.transcriptionsCount || 0}</strong>
              </div>
              <div>
                <div style={{ color: 'var(--text-muted)', fontSize: '10.5px' }}>LANGUAGES</div>
                <strong>{selectedUser.sourceLanguage} → {selectedUser.targetLanguage}</strong>
              </div>
              <div>
                <div style={{ color: 'var(--text-muted)', fontSize: '10.5px' }}>JOINED</div>
                <span>{new Date(selectedUser.createdAt).toLocaleDateString('en-IN')}</span>
              </div>
              <div>
                <div style={{ color: 'var(--text-muted)', fontSize: '10.5px' }}>LAST ACTIVE</div>
                <span>{selectedUser.lastActiveAt ? new Date(selectedUser.lastActiveAt).toLocaleString('en-IN') : '—'}</span>
              </div>
            </div>

            <div>
              <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '8px' }}>
                PAYMENT HISTORY ({(data?.orders || []).filter((o) => o.userId === selectedUser.id).length})
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {(data?.orders || []).filter((o) => o.userId === selectedUser.id).length === 0 ? (
                  <div className="nexus-card" style={{ padding: '12px', fontSize: '12px', color: 'var(--text-muted)' }}>
                    No payment orders for this user.
                  </div>
                ) : (
                  (data?.orders || [])
                    .filter((o) => o.userId === selectedUser.id)
                    .map((ord) => (
                      <div key={ord.orderId} className="nexus-card" style={{ padding: '10px 12px', background: 'var(--bg-surface-elevated)', fontSize: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <strong>{ord.plan.toUpperCase()} ({ord.billingPeriod})</strong>
                          <div style={{ fontSize: '10.5px', color: 'var(--text-muted)', fontFamily: 'monospace' }}>{ord.orderId}</div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <strong>₹{ord.amountInr}</strong>
                          <div style={{ fontSize: '10px', color: ord.status === 'PAID' ? 'var(--accent-emerald)' : '#fbbf24' }}>{ord.status}</div>
                        </div>
                      </div>
                    ))
                )}
              </div>
            </div>
          </div>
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
