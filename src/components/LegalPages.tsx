import React from 'react';
import {
  ArrowLeft,
  Shield,
  FileText,
  RotateCcw,
  Mail,
  Phone,
  MapPin,
  Globe,
  Clock,
  Sun,
  Moon,
  CheckCircle2,
} from 'lucide-react';

export type LegalPageSlug = 'privacy' | 'terms' | 'refund' | 'contact';

export const LEGAL_PATH_MAP: Record<LegalPageSlug, string> = {
  privacy: '/privacy-policy',
  terms: '/terms',
  refund: '/refund-policy',
  contact: '/contact',
};

export const MERCHANT_INFO = {
  businessName: 'Nexus Speak',
  websiteUrl: 'https://www.thenexuslab.in',
  websiteDisplay: 'www.thenexuslab.in',
  appUrl: 'https://nexus-speaks.vercel.app',
  supportEmail: 'support@thenexuslab.in',
  supportPhone: '+91 9150001868',
  supportPhoneRaw: '9150001868',
  address: 'PVM Swamy, Overhead Tank, 5A/1, 7th Street, Pattamadai, Tirunelveli, Tamil Nadu 627453, India',
  effectiveDate: '14 December 2026',
};

export function resolveLegalSlug(pathname: string, search = ''): LegalPageSlug | null {
  const cleanPath = (pathname || '/').toLowerCase().replace(/\/+$/, '') || '/';
  if (cleanPath === '/privacy-policy' || cleanPath === '/privacy') return 'privacy';
  if (cleanPath === '/terms' || cleanPath === '/terms-and-conditions') return 'terms';
  if (cleanPath === '/refund-policy' || cleanPath === '/refund' || cleanPath === '/cancellation-policy') {
    return 'refund';
  }
  if (cleanPath === '/contact' || cleanPath === '/contact-us') return 'contact';

  if (search) {
    const params = new URLSearchParams(search);
    const pageParam = (params.get('page') || '').toLowerCase();
    if (pageParam === 'privacy' || pageParam === 'privacy-policy') return 'privacy';
    if (pageParam === 'terms' || pageParam === 'terms-and-conditions') return 'terms';
    if (pageParam === 'refund' || pageParam === 'refund-policy') return 'refund';
    if (pageParam === 'contact' || pageParam === 'contact-us') return 'contact';
  }

  return null;
}

export const LegalLinksFooter: React.FC<{
  onOpenLegalPage?: (slug: LegalPageSlug) => void;
}> = ({ onOpenLegalPage }) => {
  const items: { slug: LegalPageSlug; label: string }[] = [
    { slug: 'privacy', label: 'Privacy Policy' },
    { slug: 'terms', label: 'Terms & Conditions' },
    { slug: 'refund', label: 'Refund & Cancellation' },
    { slug: 'contact', label: 'Contact Us' },
  ];

  return (
    <nav
      aria-label="Legal and policy links"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '6px 12px',
        fontSize: '11px',
        color: 'var(--text-muted)',
        paddingTop: '4px',
      }}
    >
      {items.map((item, idx) => (
        <React.Fragment key={item.slug}>
          <a
            href={LEGAL_PATH_MAP[item.slug]}
            onClick={(e) => {
              if (onOpenLegalPage) {
                e.preventDefault();
                onOpenLegalPage(item.slug);
              }
            }}
            
            style={{
              color: 'var(--text-secondary)',
              textDecoration: 'underline',
              fontWeight: 500,
            }}
          >
            {item.label}
          </a>
          {idx < items.length - 1 && <span aria-hidden="true">•</span>}
        </React.Fragment>
      ))}
    </nav>
  );
};

interface LegalPagesProps {
  activePage: LegalPageSlug;
  onSelectPage: (slug: LegalPageSlug) => void;
  onBack: () => void;
  theme: 'dark' | 'light';
  onToggleTheme?: () => void;
}

export const LegalPages: React.FC<LegalPagesProps> = ({
  activePage,
  onSelectPage,
  onBack,
  theme,
  onToggleTheme,
}) => {
  const tabs: { slug: LegalPageSlug; label: string; icon: React.ReactNode }[] = [
    { slug: 'privacy', label: 'Privacy Policy', icon: <Shield size={14} /> },
    { slug: 'terms', label: 'Terms & Conditions', icon: <FileText size={14} /> },
    { slug: 'refund', label: 'Refund & Cancellation', icon: <RotateCcw size={14} /> },
    { slug: 'contact', label: 'Contact Us', icon: <Mail size={14} /> },
  ];

  return (
    <div
      style={{
        flex: 1,
        width: '100%',
        maxWidth: '920px',
        margin: '0 auto',
        padding: '20px 18px 40px',
        display: 'flex',
        flexDirection: 'column',
        gap: '18px',
        overflowY: 'auto',
      }}
    >
      {/* Top Bar */}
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
          <button
            type="button"
            onClick={onBack}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: 'var(--radius-full)',
              background: 'var(--bg-surface-elevated)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-primary)',
              fontSize: '13px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <ArrowLeft size={15} />
            <span>Back to {MERCHANT_INFO.businessName}</span>
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <img
              src="./logo.png"
              alt="Nexus Speak"
              style={{ width: '30px', height: '30px', borderRadius: '8px', objectFit: 'cover' }}
            />
            <div>
              <div style={{ fontSize: '14px', fontWeight: 800, color: 'var(--text-primary)' }}>
                {MERCHANT_INFO.businessName}
              </div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                Policies &amp; Merchant Information
              </div>
            </div>
          </div>
        </div>

        {onToggleTheme && (
          <button
            type="button"
            onClick={onToggleTheme}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 12px',
              borderRadius: 'var(--radius-full)',
              background: 'var(--bg-surface-elevated)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-secondary)',
              fontSize: '12px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
            <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
          </button>
        )}
      </div>

      {/* Navigation Tabs */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '8px',
          padding: '6px',
          borderRadius: 'var(--radius-lg)',
          background: 'var(--bg-surface-elevated)',
          border: '1px solid var(--border-subtle)',
        }}
      >
        {tabs.map((tab) => {
          const isActive = activePage === tab.slug;
          return (
            <a
              key={tab.slug}
              href={LEGAL_PATH_MAP[tab.slug]}
              onClick={(e) => {
                e.preventDefault();
                onSelectPage(tab.slug);
              }}
              style={{
                flex: '1 1 150px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                padding: '9px 12px',
                borderRadius: 'var(--radius-md)',
                textDecoration: 'none',
                fontSize: '12px',
                fontWeight: 700,
                background: isActive ? 'var(--grad-primary)' : 'transparent',
                color: isActive ? '#ffffff' : 'var(--text-secondary)',
                transition: 'all 0.2s ease',
              }}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </a>
          );
        })}
      </div>

      {/* Policy Content Card */}
      <div
        className="nexus-card"
        style={{
          padding: '22px',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
          lineHeight: 1.65,
          fontSize: '13.5px',
          color: 'var(--text-secondary)',
        }}
      >
        {activePage === 'privacy' && (
          <>
            <div>
              <h1 style={{ fontSize: '22px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '4px' }}>
                Privacy Policy
              </h1>
              <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                Effective Date: {MERCHANT_INFO.effectiveDate} • Operated by {MERCHANT_INFO.businessName} (
                {MERCHANT_INFO.websiteDisplay})
              </p>
            </div>

            <p>
              {MERCHANT_INFO.businessName} (&ldquo;we&rdquo;, &ldquo;our&rdquo;, or &ldquo;us&rdquo;) is committed to
              protecting your personal information and voice privacy. This Privacy Policy describes how we collect,
              use, and protect your data when you use our web app, progressive web app (PWA), and Android application.
            </p>

            <section>
              <h2 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                1. Information We Collect
              </h2>
              <ul style={{ paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <li>
                  <strong>Account Information:</strong> Email address, display name, and authentication identifiers
                  managed securely via Supabase Authentication.
                </li>
                <li>
                  <strong>Voice &amp; Text Inputs:</strong> Spoken audio is streamed strictly for real-time speech-to-text
                  transcription, translation, and AI tone rewriting. When &ldquo;Delete Audio Immediately&rdquo; is enabled
                  in Settings, raw audio buffers are discarded right after processing.
                </li>
                <li>
                  <strong>Subscription &amp; Billing Metadata:</strong> Payment order IDs, selected plan tier (Pro or
                  Premium), transaction status, and expiry dates. All card, UPI, and netbanking credentials are processed
                  directly by <strong>Cashfree Payments</strong>; we never store card numbers, CVVs, or UPI PINs on our
                  servers.
                </li>
              </ul>
            </section>

            <section>
              <h2 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                2. How We Use Your Data
              </h2>
              <ul style={{ paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <li>Deliver accurate multilingual voice transcription, translation, and AI writing assistance.</li>
                <li>Sync user preferences, daily credit allowances, and optional transcript history across devices.</li>
                <li>Verify paid subscriptions, prevent fraud, and provide customer support.</li>
              </ul>
            </section>

            <section>
              <h2 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                3. Data Security &amp; Retention
              </h2>
              <p>
                All network requests use HTTPS/TLS encryption, and cloud databases enforce per-user Row Level Security
                (RLS). We never sell or rent user voice recordings or transcripts to advertisers. You can clear your
                saved history anytime from Settings or request full account deletion by emailing{' '}
                <a href={`mailto:${MERCHANT_INFO.supportEmail}`} style={{ color: 'var(--accent-primary)' }}>
                  {MERCHANT_INFO.supportEmail}
                </a>
                .
              </p>
            </section>

            <section>
              <h2 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                4. Privacy Contact
              </h2>
              <p>
                For privacy requests or data deletion inquiries, contact us at{' '}
                <a href={`mailto:${MERCHANT_INFO.supportEmail}`} style={{ color: 'var(--accent-primary)' }}>
                  {MERCHANT_INFO.supportEmail}
                </a>{' '}
                or call {MERCHANT_INFO.supportPhone}. Registered office: {MERCHANT_INFO.address}.
              </p>
            </section>
          </>
        )}

        {activePage === 'terms' && (
          <>
            <div>
              <h1 style={{ fontSize: '22px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '4px' }}>
                Terms &amp; Conditions
              </h1>
              <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                Effective Date: {MERCHANT_INFO.effectiveDate} • Merchant: {MERCHANT_INFO.businessName} (
                {MERCHANT_INFO.websiteDisplay})
              </p>
            </div>

            <p>
              By creating an account, accessing, or purchasing a subscription on {MERCHANT_INFO.businessName} (
              {MERCHANT_INFO.appUrl} and mobile app), you agree to be bound by these Terms &amp; Conditions.
            </p>

            <section>
              <h2 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                1. Service Description
              </h2>
              <p>
                {MERCHANT_INFO.businessName} provides Software-as-a-Service (SaaS) tools for speech-to-text
                transcription, cross-language translation (Tamil, English, Hindi, Telugu, Malayalam, Kannada, Spanish),
                and AI tone rewriting across web and Android floating overlay workflows.
              </p>
            </section>

            <section>
              <h2 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                2. Subscription Plans &amp; Pricing (INR)
              </h2>
              <ul style={{ paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <li>
                  <strong>Free Tier (₹0 / month):</strong> Includes 25 welcome bonus credits on Day 1, then 15 daily
                  processing credits from Day 2 onwards (resets daily at 12:00 AM IST).
                </li>
                <li>
                  <strong>Pro Plan (₹199 / month or ₹1,799 / year):</strong> Includes 500 daily processing credits, 4 AI
                  writing tones, and accelerated processing.
                </li>
                <li>
                  <strong>Premium Plan (₹399 / month or ₹3,499 / year):</strong> Unlimited daily processing, all 6 AI
                  tones + custom prompts, and priority cloud sync.
                </li>
              </ul>
            </section>

            <section>
              <h2 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                3. Payments &amp; Account Responsibilities
              </h2>
              <p>
                Payments on web and supported builds are processed securely in INR via Cashfree Payments (UPI, Credit/Debit
                Cards, NetBanking). You are responsible for maintaining the confidentiality of your account login
                credentials and using the service lawfully without abusive automation or unauthorized resale.
              </p>
            </section>

            <section>
              <h2 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                4. Governing Law &amp; Jurisdiction
              </h2>
              <p>
                These Terms are governed by the laws of India. Any disputes shall be subject to the jurisdiction of
                competent courts in Tirunelveli, Tamil Nadu, India.
              </p>
            </section>
          </>
        )}

        {activePage === 'refund' && (
          <>
            <div>
              <h1 style={{ fontSize: '22px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '4px' }}>
                Refund &amp; Cancellation Policy
              </h1>
              <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                Effective Date: {MERCHANT_INFO.effectiveDate} • Merchant: {MERCHANT_INFO.businessName}
              </p>
            </div>

            <p>
              At {MERCHANT_INFO.businessName}, we aim to provide transparent and fair billing for all our SaaS
              subscription plans (Pro and Premium).
            </p>

            <section>
              <h2 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                1. Subscription Cancellation
              </h2>
              <ul style={{ paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <li>
                  Paid plans (Monthly or Yearly) remain active until the expiry date displayed on your Upgrade screen.
                </li>
                <li>
                  If you do not wish to continue for the next cycle, you may simply choose not to renew upon expiry, or
                  email{' '}
                  <a href={`mailto:${MERCHANT_INFO.supportEmail}`} style={{ color: 'var(--accent-primary)' }}>
                    {MERCHANT_INFO.supportEmail}
                  </a>{' '}
                  to cancel any recurring mandate prior to the renewal date.
                </li>
                <li>After expiry, your account automatically reverts to the Free Starter tier (15 credits/day).</li>
              </ul>
            </section>

            <section>
              <h2 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                2. Refund Eligibility
              </h2>
              <p>
                Because {MERCHANT_INFO.businessName} provisions digital AI credits and SaaS entitlements immediately upon
                payment confirmation, completed subscription charges are generally non-refundable once credits are used.
                However, you are eligible for a <strong>100% refund</strong> in the following cases:
              </p>
              <ul style={{ paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '6px' }}>
                <li>
                  <strong>Duplicate / Double Charge:</strong> If your account was billed more than once for the same
                  order or subscription period.
                </li>
                <li>
                  <strong>Non-Activation After Debit:</strong> If money was debited from your bank/UPI/card via Cashfree
                  but the subscription did not activate even after using &ldquo;Verify / Refresh Subscription
                  Status&rdquo;.
                </li>
                <li>
                  <strong>Accidental Unused Purchase:</strong> Requests raised within <strong>48 hours</strong> of an
                  initial paid purchase with zero paid quota consumption.
                </li>
              </ul>
            </section>

            <section>
              <h2 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                3. How to Request a Refund &amp; Processing Timeline
              </h2>
              <p>
                To request a refund, email{' '}
                <a href={`mailto:${MERCHANT_INFO.supportEmail}`} style={{ color: 'var(--accent-primary)' }}>
                  {MERCHANT_INFO.supportEmail}
                </a>{' '}
                or call {MERCHANT_INFO.supportPhone} within <strong>7 days</strong> of the transaction with your
                registered email ID and Cashfree Order ID. Approved refunds are processed within{' '}
                <strong>5–7 business days</strong> directly back to your original payment method (UPI, card, or bank
                account).
              </p>
            </section>
          </>
        )}

        {activePage === 'contact' && (
          <>
            <div>
              <h1 style={{ fontSize: '22px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '4px' }}>
                Contact Us
              </h1>
              <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                We are here to help with billing, technical support, and enterprise inquiries.
              </p>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
                gap: '12px',
              }}
            >
              <div
                style={{
                  padding: '14px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-surface-elevated)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--accent-primary)', fontWeight: 700 }}>
                  <CheckCircle2 size={16} />
                  <span>Merchant Name</span>
                </div>
                <div style={{ color: 'var(--text-primary)', fontWeight: 700 }}>{MERCHANT_INFO.businessName}</div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  AI Voice-to-Text, Translation &amp; Writing SaaS
                </div>
              </div>

              <div
                style={{
                  padding: '14px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-surface-elevated)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--accent-primary)', fontWeight: 700 }}>
                  <Mail size={16} />
                  <span>Support Email</span>
                </div>
                <a
                  href={`mailto:${MERCHANT_INFO.supportEmail}`}
                  style={{ color: 'var(--text-primary)', fontWeight: 600, textDecoration: 'underline' }}
                >
                  {MERCHANT_INFO.supportEmail}
                </a>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Response within 24 business hours</div>
              </div>

              <div
                style={{
                  padding: '14px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-surface-elevated)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--accent-primary)', fontWeight: 700 }}>
                  <Phone size={16} />
                  <span>Phone / WhatsApp Support</span>
                </div>
                <a
                  href={`tel:${MERCHANT_INFO.supportPhone}`}
                  style={{ color: 'var(--text-primary)', fontWeight: 600, textDecoration: 'underline' }}
                >
                  {MERCHANT_INFO.supportPhone}
                </a>
                <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '12px', color: 'var(--text-muted)' }}>
                  <Clock size={12} />
                  <span>Mon – Sat, 10:00 AM – 6:00 PM IST</span>
                </div>
              </div>

              <div
                style={{
                  padding: '14px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-surface-elevated)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--accent-primary)', fontWeight: 700 }}>
                  <Globe size={16} />
                  <span>Official Website</span>
                </div>
                <a
                  href={MERCHANT_INFO.websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: 'var(--text-primary)', fontWeight: 600, textDecoration: 'underline' }}
                >
                  {MERCHANT_INFO.websiteDisplay}
                </a>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Web App: nexus-speaks.vercel.app</div>
              </div>
            </div>

            <div
              style={{
                padding: '14px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-surface-elevated)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '10px',
              }}
            >
              <MapPin size={18} style={{ color: 'var(--accent-primary)', flexShrink: 0, marginTop: '2px' }} />
              <div>
                <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: '2px' }}>
                  Registered Business Address
                </div>
                <div style={{ color: 'var(--text-secondary)' }}>{MERCHANT_INFO.address}</div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
