import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  CheckCircle2,
  Zap,
  RotateCcw,
  Check,
  CreditCard,
  ShieldCheck,
  AlertCircle,
  Phone,
  Receipt,
  X,
  Calendar,
  Mail,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { SubscriptionState } from '../types';
import {
  fetchPaymentHistory,
  PaymentOrderRecord,
  startCashfreeSubscriptionCheckout,
} from '../services/billingService';
import { LegalLinksFooter, LegalPageSlug } from './LegalPages';

interface SubscriptionScreenProps {
  subscription: SubscriptionState;
  onSubscriptionActivated: (nextSub: SubscriptionState) => void;
  onRefreshSubscription: () => Promise<SubscriptionState | null>;
  onOpenLegalPage?: (slug: LegalPageSlug) => void;
}

export const SubscriptionScreen: React.FC<SubscriptionScreenProps> = ({
  subscription,
  onSubscriptionActivated,
  onRefreshSubscription,
  onOpenLegalPage,
}) => {
  const [billingPeriod, setBillingPeriod] = useState<'monthly' | 'yearly'>('yearly');
  const [upgradingPlan, setUpgradingPlan] = useState<'pro' | 'premium' | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [customerPhone, setCustomerPhone] = useState('');
  const [successToast, setSuccessToast] = useState<string>('');
  const [billingError, setBillingError] = useState<string>('');
  const [showManageModal, setShowManageModal] = useState(false);
  const [paymentHistory, setPaymentHistory] = useState<PaymentOrderRecord[]>([]);

  const reloadPaymentHistory = async () => {
    const rows = await fetchPaymentHistory();
    setPaymentHistory(rows);
  };

  useEffect(() => {
    void reloadPaymentHistory();
  }, [subscription.plan, subscription.lastOrderId]);

  const handleUpgrade = async (targetPlan: 'pro' | 'premium') => {
    setUpgradingPlan(targetPlan);
    setBillingError('');
    try {
      const result = await startCashfreeSubscriptionCheckout({
        plan: targetPlan,
        billingPeriod,
        customerPhone: customerPhone.trim() || undefined,
      });

      if (result.status === 'PAID' && result.subscription) {
        onSubscriptionActivated(result.subscription);
        void reloadPaymentHistory();
        setSuccessToast(
          targetPlan === 'premium'
            ? 'Payment Verified! Nexus Speak Premium Activated.'
            : 'Payment Verified! Nexus Speak Pro Activated.'
        );
        confetti({
          particleCount: 100,
          spread: 70,
          origin: { y: 0.6 },
        });
        setTimeout(() => setSuccessToast(''), 4000);
      } else if (result.message) {
        setBillingError(result.message);
      }
    } catch (err: any) {
      setBillingError(err?.message || 'Unable to process Cashfree checkout right now.');
    } finally {
      setUpgradingPlan(null);
    }
  };

  const handleRefreshStatus = async () => {
    setRefreshing(true);
    setBillingError('');
    try {
      const latest = await onRefreshSubscription();
      await reloadPaymentHistory();
      if (latest) {
        setSuccessToast(`Subscription synced: ${latest.plan.toUpperCase()} (${latest.resetDate})`);
        setTimeout(() => setSuccessToast(''), 3000);
      } else {
        setBillingError('Sign in to sync your cloud subscription status.');
      }
    } catch (err: any) {
      setBillingError(err?.message || 'Could not refresh subscription status.');
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div style={{ padding: '16px 20px 24px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Toast feedback */}
      {successToast && (
        <div className="toast-notice">
          <Sparkles size={16} style={{ color: 'var(--accent-emerald)' }} />
          <span>{successToast}</span>
        </div>
      )}

      {/* Payment / Config error banner (always visible as floating bar + top card) */}
      {billingError && (
        <>
          <div
            role="alert"
            style={{
              position: 'fixed',
              bottom: '76px',
              left: '50%',
              transform: 'translateX(-50%)',
              width: 'calc(100% - 32px)',
              maxWidth: '460px',
              zIndex: 95,
              padding: '12px 14px',
              borderRadius: 'var(--radius-lg)',
              border: '1px solid rgba(244, 63, 94, 0.55)',
              background: 'rgba(24, 12, 18, 0.96)',
              color: '#fecdd3',
              boxShadow: '0 10px 30px rgba(0, 0, 0, 0.45)',
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: '10px',
              fontSize: '12.5px',
              lineHeight: 1.45,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
              <AlertCircle size={16} style={{ color: '#fb7185', flexShrink: 0, marginTop: '2px' }} />
              <span>{billingError}</span>
            </div>
            <button
              type="button"
              onClick={() => setBillingError('')}
              aria-label="Dismiss error"
              style={{ color: '#fda4af', padding: '2px', flexShrink: 0 }}
            >
              <X size={14} />
            </button>
          </div>
          <div
            className="nexus-card"
            style={{
              padding: '12px 14px',
              border: '1px solid rgba(244, 63, 94, 0.4)',
              background: 'rgba(244, 63, 94, 0.08)',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '10px',
              fontSize: '12px',
              color: 'var(--text-primary)',
            }}
          >
            <AlertCircle size={16} style={{ color: '#fb7185', flexShrink: 0, marginTop: '1px' }} />
            <span>{billingError}</span>
          </div>
        </>
      )}

      {/* Header */}
      <div style={{ textAlign: 'center', marginTop: '6px' }}>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '4px 12px',
            borderRadius: 'var(--radius-full)',
            background:
              subscription.plan === 'premium'
                ? 'rgba(16, 185, 129, 0.15)'
                : subscription.plan === 'pro'
                ? 'rgba(168, 85, 247, 0.15)'
                : 'rgba(99, 102, 241, 0.15)',
            border: `1px solid ${
              subscription.plan === 'premium'
                ? 'rgba(16, 185, 129, 0.3)'
                : subscription.plan === 'pro'
                ? 'rgba(168, 85, 247, 0.3)'
                : 'rgba(99, 102, 241, 0.3)'
            }`,
            color:
              subscription.plan === 'premium'
                ? 'var(--accent-emerald)'
                : subscription.plan === 'pro'
                ? '#c084fc'
                : 'var(--accent-primary)',
            fontSize: '12px',
            fontWeight: 700,
            marginBottom: '10px',
          }}
        >
          <Sparkles size={13} />
          <span>
            {subscription.plan === 'premium'
              ? 'PREMIUM MEMBER'
              : subscription.plan === 'pro'
              ? 'PRO MEMBER'
              : 'FREE TIER'}
          </span>
        </div>

        <h2 style={{ fontSize: '24px', lineHeight: 1.2, marginBottom: '6px' }}>
          Supercharge Your Voice
        </h2>
        <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
          Multilingual voice dictation, neural translation, and intelligent AI tone rewriting.
        </p>
      </div>

      {/* Current Usage Progress Card */}
      <div
        className="nexus-card"
        style={{
          padding: '16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
          background: 'var(--bg-surface-elevated)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>CURRENT ALLOWANCE</span>
            <div style={{ fontSize: '18px', fontWeight: 800, marginTop: '2px' }}>
              {subscription.plan === 'premium' ? (
                <span style={{ color: 'var(--accent-emerald)' }}>Unlimited Processing</span>
              ) : subscription.plan === 'pro' ? (
                <span style={{ color: '#c084fc' }}>{subscription.unitsRemaining} Credits Remaining</span>
              ) : (
                <span>{subscription.unitsRemaining} Credits Remaining</span>
              )}
            </div>
          </div>
          <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
            Renews: {subscription.resetDate}
          </span>
        </div>

        {subscription.plan !== 'premium' && (
          <div>
            <div
              style={{
                width: '100%',
                height: '8px',
                borderRadius: 'var(--radius-full)',
                background: 'var(--bg-muted)',
                overflow: 'hidden',
                margin: '6px 0',
              }}
            >
              <div
                style={{
                  height: '100%',
                  width: `${Math.min(100, Math.max(0, (subscription.unitsRemaining / subscription.totalUnits) * 100))}%`,
                  background:
                    subscription.plan === 'pro'
                      ? 'linear-gradient(90deg, #a855f7 0%, #6366f1 100%)'
                      : 'var(--grad-primary)',
                  borderRadius: 'var(--radius-full)',
                }}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'var(--text-muted)' }}>
              <span>{subscription.unitsRemaining} left</span>
              <span>{subscription.totalUnits} daily limit</span>
            </div>
          </div>
        )}
      </div>

      {/* Billing Switcher (Monthly vs Yearly) */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '8px',
          background: 'var(--bg-pill)',
          padding: '4px',
          borderRadius: 'var(--radius-full)',
          border: '1px solid var(--border-subtle)',
          maxWidth: '260px',
          margin: '0 auto',
        }}
      >
        <button
          onClick={() => setBillingPeriod('monthly')}
          style={{
            flex: 1,
            padding: '6px 14px',
            borderRadius: 'var(--radius-full)',
            fontSize: '12px',
            fontWeight: 600,
            color: billingPeriod === 'monthly' ? '#ffffff' : 'var(--text-secondary)',
            background: billingPeriod === 'monthly' ? 'var(--accent-primary)' : 'transparent',
          }}
        >
          Monthly
        </button>

        <button
          onClick={() => setBillingPeriod('yearly')}
          style={{
            flex: 1,
            padding: '6px 14px',
            borderRadius: 'var(--radius-full)',
            fontSize: '12px',
            fontWeight: 600,
            color: billingPeriod === 'yearly' ? '#ffffff' : 'var(--text-secondary)',
            background: billingPeriod === 'yearly' ? 'var(--accent-primary)' : 'transparent',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '4px',
          }}
        >
          <span>Yearly</span>
          <span
            style={{
              fontSize: '9px',
              padding: '1px 5px',
              borderRadius: 'var(--radius-full)',
              background: 'var(--accent-emerald)',
              color: '#ffffff',
              fontWeight: 800,
            }}
          >
            -27%
          </span>
        </button>
      </div>

      {/* No Hidden Auto-Debit Trust Pill */}
      <div style={{ textAlign: 'center', marginTop: '-10px' }}>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            fontSize: '11px',
            fontWeight: 600,
            color: 'var(--accent-emerald)',
            padding: '4px 10px',
            borderRadius: 'var(--radius-full)',
            background: 'rgba(16, 185, 129, 0.1)',
            border: '1px solid rgba(16, 185, 129, 0.25)',
          }}
        >
          <ShieldCheck size={12} />
          <span>No Hidden Auto-Debit • Transparent 30 / 365-Day Validity</span>
        </span>
      </div>

      {/* Optional Mobile Number for Faster Cashfree UPI Checkout */}
      <div
        className="nexus-card"
        style={{
          padding: '10px 14px',
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          background: 'var(--bg-surface-elevated)',
        }}
      >
        <Phone size={15} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
        <input
          type="tel"
          inputMode="numeric"
          maxLength={10}
          value={customerPhone}
          onChange={(e) => setCustomerPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
          placeholder="Optional 10-digit mobile for UPI receipt"
          style={{
            flex: 1,
            background: 'transparent',
            border: 'none',
            outline: 'none',
            color: 'var(--text-primary)',
            fontSize: '13px',
          }}
        />
        <span style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 600 }}>UPI / Card</span>
      </div>

      {/* Pricing Comparison Cards - 3 Options: Free, Pro, Premium */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>

        {/* 1. Free Plan Card */}
        <div
          className="nexus-card"
          style={{
            padding: '16px',
            background: 'var(--bg-surface-elevated)',
            border: subscription.plan === 'free' ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <div>
              <h4 style={{ fontSize: '16px', fontWeight: 700 }}>1. Free</h4>
              <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>₹0 / month</span>
            </div>
            {subscription.plan === 'free' ? (
              <span
                style={{
                  fontSize: '11px',
                  color: 'var(--accent-primary)',
                  fontWeight: 700,
                  padding: '3px 8px',
                  borderRadius: 'var(--radius-full)',
                  background: 'rgba(99, 102, 241, 0.15)',
                }}
              >
                Active Plan
              </span>
            ) : (
              <span
                style={{
                  fontSize: '11px',
                  color: 'var(--text-muted)',
                  fontWeight: 600,
                }}
              >
                Base Tier
              </span>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '12px', color: 'var(--text-secondary)', marginTop: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Check size={14} style={{ color: 'var(--accent-emerald)', flexShrink: 0 }} />
              <span><strong>15 free processing units</strong> per day (+ <strong>25 units</strong> Day-1 welcome bonus)</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Check size={14} style={{ color: 'var(--accent-emerald)', flexShrink: 0 }} />
              <span>Basic speech transcription & translation</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Check size={14} style={{ color: 'var(--accent-emerald)', flexShrink: 0 }} />
              <span>Local device history controls</span>
            </div>
          </div>
        </div>

        {/* 2. Pro Plan Card */}
        <div
          className="nexus-card"
          style={{
            border: subscription.plan === 'pro' ? '2px solid #a855f7' : '1px solid rgba(168, 85, 247, 0.35)',
            background: 'var(--bg-card-pro)',
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              position: 'absolute',
              top: '12px',
              right: '12px',
              background: 'linear-gradient(135deg, #a855f7 0%, #6366f1 100%)',
              color: '#ffffff',
              fontSize: '10px',
              fontWeight: 800,
              padding: '3px 8px',
              borderRadius: 'var(--radius-full)',
              textTransform: 'uppercase',
              letterSpacing: '0.04em',
            }}
          >
            Popular
          </div>

          <h3 style={{ fontSize: '18px', marginBottom: '4px' }}>2. Pro</h3>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', marginBottom: '14px' }}>
            <span style={{ fontSize: '28px', fontWeight: 800, color: 'var(--text-primary)' }}>
              {billingPeriod === 'yearly' ? '₹1,799' : '₹199'}
            </span>
            <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
              /{billingPeriod === 'yearly' ? 'year (~₹149/mo)' : 'month'}
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
            {[
              '500 processing units per day',
              'Fast translation across all 5 regional languages',
              '4 AI writing tones (Fix Grammar, Professional, Friendly, Concise)',
              'Accelerated neural processing speed',
              'Unlimited local history & search',
            ].map((feat, idx) => (
              <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px' }}>
                <CheckCircle2 size={15} style={{ color: '#c084fc', flexShrink: 0 }} />
                <span style={{ color: 'var(--text-primary)' }}>{feat}</span>
              </div>
            ))}
          </div>

          {subscription.plan === 'pro' ? (
            <button
              type="button"
              onClick={() => setShowManageModal(true)}
              style={{
                width: '100%',
                padding: '12px',
                borderRadius: 'var(--radius-full)',
                background: 'var(--bg-muted)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-primary)',
                fontWeight: 600,
                fontSize: '13px',
                cursor: 'pointer',
              }}
            >
              Current Active Plan (Manage)
            </button>
          ) : subscription.plan === 'premium' ? (
            <div
              style={{
                width: '100%',
                padding: '12px',
                borderRadius: 'var(--radius-full)',
                background: 'rgba(16, 185, 129, 0.1)',
                border: '1px solid rgba(16, 185, 129, 0.28)',
                color: 'var(--accent-emerald)',
                fontWeight: 700,
                fontSize: '13px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
              }}
            >
              <CheckCircle2 size={15} />
              <span>Included in Premium</span>
            </div>
          ) : (
            <button
              onClick={() => handleUpgrade('pro')}
              disabled={upgradingPlan !== null}
              style={{
                width: '100%',
                padding: '13px',
                borderRadius: 'var(--radius-full)',
                background: 'linear-gradient(135deg, #9333ea 0%, #4f46e5 100%)',
                color: '#ffffff',
                fontWeight: 700,
                fontSize: '14px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                boxShadow: '0 4px 14px rgba(168, 85, 247, 0.3)',
              }}
            >
              <Zap size={16} />
              <span>{upgradingPlan === 'pro' ? 'Opening Cashfree Checkout...' : 'Pay & Upgrade to Pro'}</span>
            </button>
          )}
        </div>

        {/* 3. Premium Plan Card */}
        <div
          className="nexus-card"
          style={{
            border: subscription.plan === 'premium' ? '2px solid var(--accent-emerald)' : '2px solid var(--accent-primary)',
            background: 'var(--bg-card-premium)',
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              position: 'absolute',
              top: '12px',
              right: '12px',
              background: 'var(--grad-primary)',
              color: '#ffffff',
              fontSize: '10px',
              fontWeight: 800,
              padding: '3px 8px',
              borderRadius: 'var(--radius-full)',
              textTransform: 'uppercase',
              letterSpacing: '0.04em',
            }}
          >
            Recommended
          </div>

          <h3 style={{ fontSize: '18px', marginBottom: '4px' }}>3. Premium</h3>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', marginBottom: '14px' }}>
            <span style={{ fontSize: '28px', fontWeight: 800, color: 'var(--text-primary)' }}>
              {billingPeriod === 'yearly' ? '₹3,499' : '₹399'}
            </span>
            <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
              /{billingPeriod === 'yearly' ? 'year (~₹291/mo)' : 'month'}
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
            {[
              'Unlimited transcription duration & storage',
              'High-precision Tamil, Kannada, Hindi, Telugu, Malayalam & Spanish translation',
              'All 6 AI rewriting tones + Custom Prompts',
              'Direct Keyboard Extension (iOS & Android IME)',
              'Priority neural processing & zero wait queue',
              'Cross-device cloud sync with strict encryption',
            ].map((feat, idx) => (
              <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px' }}>
                <CheckCircle2 size={15} style={{ color: 'var(--accent-emerald)', flexShrink: 0 }} />
                <span style={{ color: 'var(--text-primary)' }}>{feat}</span>
              </div>
            ))}
          </div>

          {subscription.plan === 'premium' ? (
            <button
              type="button"
              onClick={() => setShowManageModal(true)}
              style={{
                width: '100%',
                padding: '12px',
                borderRadius: 'var(--radius-full)',
                background: 'var(--bg-muted)',
                border: '1px solid rgba(16, 185, 129, 0.35)',
                color: 'var(--text-primary)',
                fontWeight: 600,
                fontSize: '13px',
                cursor: 'pointer',
              }}
            >
              Current Active Plan (Manage)
            </button>
          ) : (
            <button
              onClick={() => handleUpgrade('premium')}
              disabled={upgradingPlan !== null}
              style={{
                width: '100%',
                padding: '14px',
                borderRadius: 'var(--radius-full)',
                background: 'var(--grad-primary)',
                color: '#ffffff',
                fontWeight: 700,
                fontSize: '14px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                boxShadow: 'var(--shadow-glow)',
              }}
            >
              <CreditCard size={16} />
              <span>{upgradingPlan === 'premium' ? 'Opening Cashfree Checkout...' : 'Pay & Upgrade to Premium'}</span>
            </button>
          )}
        </div>

      </div>

      {/* Recent Payments & Receipts History */}
      {paymentHistory.length > 0 && (
        <div
          className="nexus-card"
          style={{
            padding: '16px',
            background: 'var(--bg-surface-elevated)',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>
              <Receipt size={15} style={{ color: 'var(--accent-primary)' }} />
              <span>Recent Payments &amp; Receipts</span>
            </div>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Last {paymentHistory.length}</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {paymentHistory.map((ord) => {
              const isPaid = ord.status === 'PAID';
              const isFailed = ord.status === 'FAILED' || ord.status === 'EXPIRED' || ord.status === 'TERMINATED';
              const dateSrc = ord.paidAt || ord.createdAt;
              const dateLabel = dateSrc
                ? new Date(dateSrc).toLocaleDateString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })
                : '';
              return (
                <div
                  key={ord.orderId}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-muted)',
                    border: '1px solid var(--border-subtle)',
                    fontSize: '12px',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                      {ord.plan === 'premium' ? 'Premium' : 'Pro'} ({ord.billingPeriod === 'yearly' ? 'Yearly' : 'Monthly'})
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {dateLabel} • {ord.orderId}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div style={{ fontWeight: 800, color: 'var(--text-primary)' }}>₹{ord.amountInr}</div>
                    <span
                      style={{
                        display: 'inline-block',
                        fontSize: '10px',
                        fontWeight: 800,
                        padding: '2px 7px',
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
            })}
          </div>
        </div>
      )}

      {/* Verify & Cashfree SaaS Footer info */}
      <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '6px' }}>
        <button
          onClick={handleRefreshStatus}
          disabled={refreshing}
          style={{
            fontSize: '12px',
            color: 'var(--text-muted)',
            textDecoration: 'underline',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '5px',
          }}
        >
          <RotateCcw size={12} />
          <span>{refreshing ? 'Syncing Subscription...' : 'Verify / Refresh Subscription Status'}</span>
        </button>

        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            fontSize: '11px',
            color: 'var(--text-muted)',
            lineHeight: 1.4,
          }}
        >
          <ShieldCheck size={14} style={{ color: 'var(--accent-emerald)', flexShrink: 0 }} />
          <span>Secured by Cashfree Payments (UPI, Cards, NetBanking) & Supabase RLS Entitlements.</span>
        </div>

        <LegalLinksFooter onOpenLegalPage={onOpenLegalPage} />
      </div>

      {/* Manage Active Plan Modal */}
      {showManageModal && (
        <div
          onClick={() => setShowManageModal(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(2, 6, 23, 0.72)',
            backdropFilter: 'blur(6px)',
            zIndex: 90,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <div
            className="nexus-card"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '420px',
              padding: '20px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Sparkles size={18} style={{ color: 'var(--accent-emerald)' }} />
                <h3 style={{ fontSize: '17px', fontWeight: 800 }}>Manage Subscription</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowManageModal(false)}
                style={{
                  width: '30px',
                  height: '30px',
                  borderRadius: '50%',
                  background: 'var(--bg-muted)',
                  color: 'var(--text-secondary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <X size={16} />
              </button>
            </div>

            <div
              style={{
                padding: '12px 14px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-surface-elevated)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                fontSize: '12.5px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Active Tier</span>
                <strong style={{ color: 'var(--accent-emerald)', textTransform: 'uppercase' }}>
                  {subscription.plan} ({subscription.billingPeriod})
                </strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Daily Allowance</span>
                <strong style={{ color: 'var(--text-primary)' }}>
                  {subscription.plan === 'premium' ? 'Unlimited Units' : `${subscription.totalUnits} Units / Day`}
                </strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Calendar size={12} /> Validity
                </span>
                <strong style={{ color: 'var(--text-primary)' }}>{subscription.resetDate}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Payment Gateway</span>
                <strong style={{ color: 'var(--text-primary)' }}>
                  {subscription.provider === 'cashfree' ? 'Cashfree Payments' : subscription.provider || 'Cloud Sync'}
                </strong>
              </div>
              {(subscription.lastOrderId || paymentHistory[0]?.orderId) && (
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Latest Order</span>
                  <span style={{ color: 'var(--text-secondary)', fontSize: '11px', fontFamily: 'monospace' }}>
                    {subscription.lastOrderId || paymentHistory[0]?.orderId}
                  </span>
                </div>
              )}
            </div>

            <div
              style={{
                padding: '10px 12px',
                borderRadius: 'var(--radius-md)',
                background: 'rgba(16, 185, 129, 0.08)',
                border: '1px solid rgba(16, 185, 129, 0.25)',
                fontSize: '11.5px',
                color: 'var(--text-secondary)',
                lineHeight: 1.45,
              }}
            >
              No hidden auto-debit is charged. Your plan stays active until the expiry date above and reverts cleanly to
              the Free tier unless you choose to renew.
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => {
                  setShowManageModal(false);
                  onOpenLegalPage?.('refund');
                }}
                style={{
                  flex: 1,
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-full)',
                  background: 'var(--bg-muted)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-primary)',
                  fontSize: '12px',
                  fontWeight: 600,
                }}
              >
                Refund Policy
              </button>
              <a
                href="mailto:support@thenexuslab.in?subject=Nexus%20Speak%20Subscription%20Support"
                style={{
                  flex: 1,
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-full)',
                  background: 'var(--grad-primary)',
                  color: '#ffffff',
                  fontSize: '12px',
                  fontWeight: 700,
                  textDecoration: 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}
              >
                <Mail size={13} />
                <span>Support</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
