import React, { useState, useEffect } from 'react';
import {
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
import { LegalLinksFooter, LegalPageSlug } from './LegalPages';

type AuthMode = 'signin' | 'signup' | 'forgot' | 'recovery';

interface AuthScreenProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  recoveryMode?: boolean;
  onRecoveryComplete?: () => void;
  onAuthSuccess?: (user: any) => void;
  onOpenLegalPage?: (slug: LegalPageSlug) => void;
}

function withAuthTimeout<T>(promise: Promise<T>, ms = 15000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('Login request timed out. Please check your internet connection and try again.'));
    }, ms);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  theme,
  onToggleTheme,
  recoveryMode = false,
  onRecoveryComplete,
  onAuthSuccess,
  onOpenLegalPage,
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
    setPendingConfirmEmail('');
  };

  const getRedirectUrl = () => {
    if (typeof window === 'undefined') return undefined;
    const { protocol, hostname, origin } = window.location;
    if (protocol === 'file:' || hostname === 'appassets.androidplatform.net') {
      return undefined;
    }
    return origin;
  };

  const formatAuthError = (rawMessage: string, targetEmail: string): string => {
    const lower = rawMessage.toLowerCase();
    if (lower.includes('rate limit') || lower.includes('too many requests')) {
      setPendingConfirmEmail('');
      return 'Email rate limit reached (Supabase free plan allows 2 emails/hour). Turn OFF "Confirm email" in Supabase Dashboard → Authentication → Providers → Email for instant unlimited signups, or Sign In with an existing confirmed account.';
    }
    if (lower.includes('email not confirmed')) {
      setPendingConfirmEmail(targetEmail);
      return 'Please confirm your email address first, or turn OFF "Confirm email" in Supabase Auth settings.';
    }
    if (lower.includes('invalid login credentials')) {
      setPendingConfirmEmail('');
      return 'Incorrect email or password, or account is not created yet. If signup hit the email limit, create your account in Create Account after turning off "Confirm email" in Supabase.';
    }
    if (lower.includes('already registered')) {
      setPendingConfirmEmail('');
      return 'This email is already registered. Switch to Sign In or use Forgot Password.';
    }
    return rawMessage;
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
        const { data, error } = await withAuthTimeout(
          supabase.auth.signInWithPassword({
            email: cleanEmail,
            password,
          })
        );
        if (error) {
          setErrorMsg(formatAuthError(error.message, cleanEmail));
        } else if (data?.session?.user) {
          onAuthSuccess?.(data.session.user);
        }
      } else if (mode === 'signup') {
        const cleanName = fullName.trim() || cleanEmail.split('@')[0];
        const redirectUrl = getRedirectUrl();
        const { data, error } = await withAuthTimeout(
          supabase.auth.signUp({
            email: cleanEmail,
            password,
            options: {
              data: { full_name: cleanName },
              ...(redirectUrl ? { emailRedirectTo: redirectUrl } : {}),
            },
          })
        );

        if (error) {
          setErrorMsg(formatAuthError(error.message, cleanEmail));
        } else if (data?.session?.user) {
          onAuthSuccess?.(data.session.user);
        } else if (data.user && !data.session) {
          setPendingConfirmEmail(cleanEmail);
          setSuccessMsg(
            `Account created! Check ${cleanEmail} for the verification link, then Sign In.`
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
          setErrorMsg(formatAuthError(error.message, cleanEmail));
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
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: pendingConfirmEmail,
      });
      if (error) {
        setErrorMsg(formatAuthError(error.message, pendingConfirmEmail));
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
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      {/* Pinned Top Bar (Never clips on scroll) */}
      <header
        className="phone-island-bar"
        style={{ padding: '12px 18px', flexShrink: 0 }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <img
            src="./logo.png"
            alt="Nexus Speak"
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '10px',
              objectFit: 'cover',
              boxShadow: '0 4px 12px rgba(99, 102, 241, 0.35)',
              flexShrink: 0,
            }}
          />
          <div>
            <div style={{ fontWeight: 800, fontSize: '15px', color: 'var(--text-primary)', lineHeight: 1.15 }}>
              Nexus Speak
            </div>
            <div style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 500 }}>
              AI Voice & Translation
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          style={{
            padding: '6px 12px',
            borderRadius: 'var(--radius-full)',
            background: 'var(--bg-muted)',
            border: '1px solid var(--border-subtle)',
            color: 'var(--text-primary)',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: '11px',
            fontWeight: 600,
          }}
          title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} theme`}
        >
          {theme === 'dark' ? <Sun size={13} /> : <Moon size={13} />}
          <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
        </button>
      </header>

      {/* Scrollable Auth Content */}
      <div
        className="screen-scroll-container"
        style={{
          padding: '20px 18px 24px',
          gap: '16px',
          justifyContent: 'center',
        }}
      >
        <div style={{ width: '100%', maxWidth: '420px', margin: '0 auto' }}>
          {/* Hero Heading */}
          <div style={{ textAlign: 'center', marginBottom: '18px' }}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '4px 10px',
                borderRadius: 'var(--radius-full)',
                background: 'rgba(99, 102, 241, 0.12)',
                border: '1px solid rgba(99, 102, 241, 0.25)',
                color: 'var(--accent-primary)',
                fontSize: '11px',
                fontWeight: 700,
                marginBottom: '10px',
              }}
            >
              <span>✨ Multilingual Voice Studio</span>
            </div>

            <h1 style={{ fontSize: '24px', color: 'var(--text-primary)', marginBottom: '6px' }}>
              {mode === 'signin' && 'Welcome Back'}
              {mode === 'signup' && 'Create Your Account'}
              {mode === 'forgot' && 'Forgot Password?'}
              {mode === 'recovery' && 'Set New Password'}
            </h1>
            <p style={{ fontSize: '12px', color: 'var(--text-secondary)', maxWidth: '310px', margin: '0 auto', lineHeight: 1.5 }}>
              {mode === 'signin' && 'Sign in with your email and password to unlock your voice studio & floating bubble.'}
              {mode === 'signup' && 'Sign up to sync your voice transcripts, translations & credits across devices.'}
              {mode === 'forgot' && 'Enter your email address and we will send you a password reset link.'}
              {mode === 'recovery' && 'Choose a new password with at least 6 characters.'}
            </p>
          </div>

          {/* Card */}
          <div
            className="nexus-card"
            style={{
              padding: '18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
              boxShadow: 'var(--shadow-md)',
            }}
          >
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
                  color: theme === 'dark' ? '#fda4af' : '#be123c',
                  fontSize: '12px',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '8px',
                  lineHeight: 1.45,
                }}
              >
                <AlertCircle size={15} style={{ flexShrink: 0, marginTop: '2px', color: 'var(--accent-rose)' }} />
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
                  color: theme === 'dark' ? '#6ee7b7' : '#047857',
                  fontSize: '12px',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '8px',
                  lineHeight: 1.45,
                }}
              >
                <CheckCircle2 size={15} style={{ flexShrink: 0, marginTop: '2px', color: 'var(--accent-emerald)' }} />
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
                  <div className="auth-input-box">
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
                  <div className="auth-input-box">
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

                  <div className="auth-input-box">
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
                  <div className="auth-input-box">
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

        {/* Footer Security Badge & Legal Links */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '6px',
            fontSize: '11px',
            color: 'var(--text-muted)',
            paddingTop: '6px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
            <ShieldCheck size={14} style={{ color: 'var(--accent-emerald)' }} />
            <span>Mandatory Account Access • Cloud Sync Ready</span>
          </div>
          <LegalLinksFooter onOpenLegalPage={onOpenLegalPage} />
        </div>
      </div>
    </div>
  );
};
