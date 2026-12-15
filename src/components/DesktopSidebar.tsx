import React from 'react';
import { Mic, Clock, Sparkles, Sliders, Smartphone } from 'lucide-react';
import { ActiveScreen, SubscriptionState, UserProfile, isNativeAndroidApp } from '../types';

interface DesktopSidebarProps {
  activeScreen: ActiveScreen;
  onSelectScreen: (screen: ActiveScreen) => void;
  historyCount: number;
  user: UserProfile;
  subscription: SubscriptionState;
}

const NAV_ITEMS: { id: ActiveScreen; label: string; icon: React.FC<{ size?: number }> }[] = [
  { id: 'studio', label: 'Voice Studio', icon: Mic },
  { id: 'history', label: 'History', icon: Clock },
  { id: 'keyboard-demo', label: 'Mobile App & Bubble', icon: Smartphone },
  { id: 'subscription', label: 'Plans & Billing', icon: Sparkles },
  { id: 'settings', label: 'Settings', icon: Sliders },
];

export const DesktopSidebar: React.FC<DesktopSidebarProps> = ({
  activeScreen,
  onSelectScreen,
  historyCount,
  user,
  subscription,
}) => {
  const isNativeApk = isNativeAndroidApp();
  const visibleItems = isNativeApk
    ? NAV_ITEMS.filter((item) => item.id !== 'keyboard-demo')
    : NAV_ITEMS;

  return (
    <aside className="desktop-sidebar">
      {/* Brand Lockup */}
      <div className="sidebar-brand">
        <img
          src="./logo.png"
          alt="Nexus Speak"
          style={{
            width: '38px',
            height: '38px',
            borderRadius: '10px',
            objectFit: 'cover',
            boxShadow: '0 4px 14px rgba(99, 102, 241, 0.3)',
            flexShrink: 0,
          }}
        />
        <div>
          <div style={{ fontWeight: 800, fontSize: '16px', letterSpacing: '-0.02em', color: 'var(--text-primary)' }}>
            Nexus Speak
          </div>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
            AI Voice &amp; Translation
          </div>
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="sidebar-nav">
        {visibleItems.map(({ id, label, icon: Icon }) => {
          const isActive = activeScreen === id;
          const isNativeApk = isNativeAndroidApp();
  const visibleItems = isNativeApk
    ? NAV_ITEMS.filter((item) => item.id !== 'keyboard-demo')
    : NAV_ITEMS;

  return (
            <button
              key={id}
              onClick={() => onSelectScreen(id)}
              className={`sidebar-nav-btn ${isActive ? 'active' : ''}`}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Icon size={17} />
                <span>{label}</span>
              </span>
              {id === 'history' && historyCount > 0 && (
                <span className="sidebar-count-pill">{historyCount}</span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom Plan & Account Card */}
      <div className="sidebar-footer">
        <button
          onClick={() => onSelectScreen('subscription')}
          className="sidebar-plan-card"
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
            <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--accent-primary)' }}>
              {subscription.plan} Plan
            </span>
            <Sparkles size={13} style={{ color: 'var(--accent-primary)' }} />
          </div>
          <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)', textAlign: 'left' }}>
            {subscription.plan === 'premium'
              ? 'Unlimited AI Units'
              : `${subscription.unitsRemaining} / ${subscription.totalUnits} Units Left`}
          </div>
        </button>

        <div className="sidebar-user-chip">
          <div className="sidebar-avatar">
            {(user.name || user.email || 'N').charAt(0).toUpperCase()}
          </div>
          <div style={{ minWidth: 0, textAlign: 'left' }}>
            <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {user.name}
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {user.email}
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
};
