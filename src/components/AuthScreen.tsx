import React, { useState, useEffect } from 'react';
import {
  Mic,
  Mail,
  Lock,
  User,
  Eye,
  EyeOff,
  ArrowRight,
  Sun,
  Moon,
  AlertCircle,
  CheckCircle2,
  Loader2,
  ArrowLeft,
  ShieldCheck,
} from 'lucide-react';
import { supabase } from '../services/supabaseClient';

type AuthMode = 'signin' | 'signup' | 'forgot' | 'recovery';

interface AuthScreenProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  recoveryMode?: boolean;
  onRecoveryComplete?: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  theme,
  onToggleTheme,
  recoveryMode = false,
  onRecoveryComplete,
}) => {
  const [mode, setMode] = useState<AuthMode>(recoveryMode ? 'recovery' : 'signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [pendingConfirmEmail, setPendingConfirmEmail] = useState('');

  useEffect(() => {
    if (recoveryMode) {
      setMode('recovery');
    }
  }, [recoveryMode]);

  const clearFeedback = () => {
    setErrorMsg('');
    setSuccessMsg('');
  };

  const getRedirectUrl = () => {
    if (typeof window === 'undefined') return undefined;
    const { protocol, hostname, origin } = window.location;
    if (protocol === 'file:' || hostname === 'appassets.androidplatform.net') {
      return undefined;
    }
    return origin;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();

    const cleanEmail = email.trim().toLowerCase();

    if (mode !== 'recovery') {
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        setErrorMsg('Please enter a valid email address.');
        return;
      }
    }

    if (mode === 'signin' || mode === 'signup' || mode === 'recovery') {
      if (password.length < 6) {
        setErrorMsg('Password must be at least 6 characters.');
        return;
      }
    }

    if (mode === 'recovery' && password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) {
          if (error.message.toLowerCase().includes('email not confirmed')) {
            setPendingConfirmEmail(cleanEmail);
            setErrorMsg('Please verify your email first. Check your inbox or resend verification below.');
          } else if (error.message.toLowerCase().includes('invalid login credentials')) {
            setErrorMsg('Incorrect email or password. Please try again.');
          } else {
            setErrorMsg(error.message);
          }
        }
      } else if (mode === 'signup') {
        const cleanName = fullName.trim() || cleanEmail.split('@')[0];
        const redirectUrl = getRedirectUrl();
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: { full_name: cleanName },
            ...(redirectUrl ? { emailRedirectTo: redirectUrl } : {}),
          },
        });

        if (error) {
          setErrorMsg(error.message);
        } else if (data.user && !data.session) {
          setPendingConfirmEmail(cleanEmail);
          setSuccessMsg(
            `Account created! We sent a verification link to ${cleanEmail}. Verify your email and then Sign In.`
          );
          setMode('signin');
          setPassword('');
        }
      } else if (mode === 'forgot') {
        const redirectUrl = getRedirectUrl();
        const { error } = await supabase.auth.resetPasswordForEmail(
          cleanEmail,
          redirectUrl ? { redirectTo: redirectUrl } : undefined
        );
        if (error) {
          setErrorMsg(error.message);
        } else {
          setSuccessMsg(
            `Password reset link sent to ${cleanEmail}. Check your inbox (and spam folder) to set a new password.`
          );
        }
      } else if (mode === 'recovery') {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) {
          setErrorMsg(error.message);
        } else {
          setSuccessMsg('Password updated successfully!');
          onRecoveryComplete?.();
        }
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Network error. Please check your internet connection.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (!pendingConfirmEmail) return;
    setLoading(true);
    clearFeedback();
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: pendingConfirmEmail,
      });
      if (error) {
        setErrorMsg(error.message);
      } else {
        setSuccessMsg(`Verification email resent to ${pendingConfirmEmail}.`);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not resend email.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '20px 22px 24px',
        overflowY: 'auto',
      }}
    >
      {/* Top Bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '10px',
              background: 'var(--grad-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              boxShadow: '0 4px 14px rgba(99, 102, 241, 0.4)',
            }}
          >
            <Mic size={18} strokeWidth={2.4} />
          </div>
          <div>
            <div style={{ fontWeight: 800, fontSize: '16px', color: 'var(--text-primary)', lineHeight: 1.1 }}>
              Nexus Speak
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>AI Voice & Translation</div>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          style={{
            padding: '7px 10px',
            borderRadius: 'var(--radius-full)',
            background: 'var(--bg-muted)',
            border: '1px solid var(--border-subtle)',
            color: 'var(--text-secondary)',
            display: 'flex',
            alignItems: 'center',
            gap: '5px',
            fontSize: '11px',
            fontWeight: 600,
          }}
          title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} theme`}
        >
          {theme === 'dark' ? <Sun size={13} /> : <Moon size={13} />}
          <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
        </button>
      </div>

      {/* Main Auth Card */}
      <div style={{ margin: 'auto 0', padding: '18px 0' }}>
        <div style={{ textAlign: 'center', marginBottom: '20px' }}>
          <h1 style={{ fontSize: '26px', color: 'var(--text-primary)', marginBottom: '6px' }}>
            {mode === 'signin' && 'Welcome Back'}
            {mode === 'signup' && 'Create Your Account'}
            {mode === 'forgot' && 'Forgot Password?'}
            {mode === 'recovery' && 'Set New Password'}
          </h1>
          <p style={{ fontSize: '13px', color: 'var(--text-secondary)', maxWidth: '310px', margin: '0 auto' }}>
            {mode === 'signin' && 'Sign in with your email and password to unlock your voice studio & floating bubble.'}
            {mode === 'signup' && 'Sign up to sync your voice transcripts, translations & credits across devices.'}
            {mode === 'forgot' && 'Enter your email address and we will send you a password reset link.'}
            {mode === 'recovery' && 'Choose a new password with at least 6 characters.'}
          </p>
        </div>

        <div className="nexus-card" style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Sign In / Sign Up Switcher */}
          {(mode === 'signin' || mode === 'signup') && (
            <div className="mode-pill-bar">
              <button
                type="button"
                className={`mode-pill ${mode === 'signin' ? 'active' : ''}`}
                onClick={() => {
                  setMode('signin');
                  clearFeedback();
                }}
              >
                Sign In
              </button>
              <button
                type="button"
                className={`mode-pill ${mode === 'signup' ? 'active' : ''}`}
                onClick={() => {
                  setMode('signup');
                  clearFeedback();
                }}
              >
                Create Account
              </button>
            </div>
          )}

          {/* Error Banner */}
          {errorMsg && (
            <div
              style={{
                padding: '10px 12px',
                borderRadius: 'var(--radius-md)',
                background: 'rgba(244, 63, 94, 0.12)',
                border: '1px solid rgba(244, 63, 94, 0.3)',
                color: 'var(--accent-rose)',
                fontSize: '12px',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '8px',
                lineHeight: 1.4,
              }}
            >
              <AlertCircle size={15} style={{ flexShrink: 0, marginTop: '1px' }} />
              <div style={{ flex: 1 }}>
                <div>{errorMsg}</div>
                {pendingConfirmEmail && (
                  <button
                    type="button"
                    onClick={handleResendVerification}
                    disabled={loading}
                    style={{
                      marginTop: '6px',
                      fontSize: '11px',
                      fontWeight: 700,
                      color: 'var(--accent-primary)',
                      textDecoration: 'underline',
                    }}
                  >
                    Resend verification email
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Success Banner */}
          {successMsg && (
            <div
              style={{
                padding: '10px 12px',
                borderRadius: 'var(--radius-md)',
                background: 'rgba(16, 185, 129, 0.12)',
                border: '1px solid rgba(16, 185, 129, 0.3)',
                color: 'var(--accent-emerald)',
                fontSize: '12px',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '8px',
                lineHeight: 1.4,
              }}
            >
              <CheckCircle2 size={15} style={{ flexShrink: 0, marginTop: '1px' }} />
              <span>{successMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {mode === 'signup' && (
              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '12px',
                    fontWeight: 600,
                    color: 'var(--text-secondary)',
                    marginBottom: '6px',
                  }}
                >
                  Full Name
                </label>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <User size={16} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                  <input
                    type="text"
                    placeholder="Enter your name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    autoComplete="name"
                    style={{
                      flex: 1,
                      background: 'transparent',
                      border: 'none',
                      fontSize: '14px',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>
              </div>
            )}

            {mode !== 'recovery' && (
              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '12px',
                    fontWeight: 600,
                    color: 'var(--text-secondary)',
                    marginBottom: '6px',
                  }}
                >
                  Email Address
                </label>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <Mail size={16} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                  <input
                    type="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    required
                    style={{
                      flex: 1,
                      background: 'transparent',
                      border: 'none',
                      fontSize: '14px',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>
              </div>
            )}

            {(mode === 'signin' || mode === 'signup' || mode === 'recovery') && (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <label
                    style={{
                      fontSize: '12px',
                      fontWeight: 600,
                      color: 'var(--text-secondary)',
                    }}
                  >
                    {mode === 'recovery' ? 'New Password' : 'Password'}
                  </label>
                  {mode === 'signin' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('forgot');
                        clearFeedback();
                      }}
                      style={{
                        fontSize: '11px',
                        fontWeight: 600,
                        color: 'var(--accent-primary)',
                      }}
                    >
                      Forgot Password?
                    </button>
                  )}
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <Lock size={16} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder={mode === 'signup' ? 'Min. 6 characters' : 'Enter password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                    required
                    style={{
                      flex: 1,
                      background: 'transparent',
                      border: 'none',
                      fontSize: '14px',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    style={{ color: 'var(--text-muted)', display: 'flex', padding: '2px' }}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
            )}

            {mode === 'recovery' && (
              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '12px',
                    fontWeight: 600,
                    color: 'var(--text-secondary)',
                    marginBottom: '6px',
                  }}
                >
                  Confirm New Password
                </label>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <Lock size={16} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Re-enter password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    autoComplete="new-password"
                    required
                    style={{
                      flex: 1,
                      background: 'transparent',
                      border: 'none',
                      fontSize: '14px',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              style={{
                width: '100%',
                padding: '13px',
                borderRadius: 'var(--radius-full)',
                background: 'var(--grad-primary)',
                color: '#ffffff',
                fontWeight: 700,
                fontSize: '14px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                marginTop: '4px',
                boxShadow: 'var(--shadow-glow)',
                opacity: loading ? 0.8 : 1,
              }}
            >
              {loading ? (
                <>
                  <Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} />
                  <span>Please wait...</span>
                </>
              ) : (
                <>
                  <span>
                    {mode === 'signin' && 'Sign In to Nexus Speak'}
                    {mode === 'signup' && 'Create Account'}
                    {mode === 'forgot' && 'Send Reset Link'}
                    {mode === 'recovery' && 'Update Password'}
                  </span>
                  <ArrowRight size={16} />
                </>
              )}
            </button>
          </form>

          {mode === 'forgot' && (
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                clearFeedback();
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                fontSize: '12px',
                fontWeight: 600,
                color: 'var(--text-secondary)',
                padding: '4px',
              }}
            >
              <ArrowLeft size={14} />
              <span>Back to Sign In</span>
            </button>
          )}
        </div>
      </div>

      {/* Footer Security Badge */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '6px',
          fontSize: '11px',
          color: 'var(--text-muted)',
        }}
      >
        <ShieldCheck size={14} style={{ color: 'var(--accent-emerald)' }} />
        <span>Mandatory Account Access • Cloud Sync Ready</span>
      </div>
    </div>
  );
};
