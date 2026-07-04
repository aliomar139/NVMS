import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../context/ThemeContext';

/* ── tiny helper ──────────────────────────────────────────────────────────── */
const API = 'http://localhost:5000/api/auth';

const isValidEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

/* ── password strength ────────────────────────────────────────────────────── */
function PasswordStrength({ password }) {
  const score = [
    password.length >= 8,
    /[A-Z]/.test(password),
    /[0-9]/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ].filter(Boolean).length;

  const labels = ['', 'Weak', 'Fair', 'Good', 'Strong'];
  const colors = ['', '#ef4444', '#f59e0b', '#3b82f6', '#10b981'];

  if (!password) return null;
  return (
    <div style={{ marginTop: 8 }}>
      <div style={{ display: 'flex', gap: 4, marginBottom: 4 }}>
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            style={{
              flex: 1, height: 4, borderRadius: 4,
              background: i <= score ? colors[score] : '#e2e8f0',
              transition: 'background 0.3s',
            }}
          />
        ))}
      </div>
      <p style={{ fontSize: 11, color: colors[score], fontWeight: 600, margin: 0 }}>
        {labels[score]}
      </p>
    </div>
  );
}

/* ── OTP digit inputs ─────────────────────────────────────────────────────── */
function OtpInput({ value, onChange }) {
  const refs = [useRef(), useRef(), useRef(), useRef(), useRef(), useRef()];
  const digits = value.split('').concat(Array(6).fill('')).slice(0, 6);

  const handleKey = (i, e) => {
    if (e.key === 'Backspace') {
      const next = digits.slice(); next[i] = '';
      onChange(next.join(''));
      if (i > 0) refs[i - 1].current.focus();
    } else if (/^\d$/.test(e.key)) {
      const next = digits.slice(); next[i] = e.key;
      onChange(next.join(''));
      if (i < 5) refs[i + 1].current.focus();
    }
  };

  // Source-of-truth handler so keyboard autofill / SMS one-time-code (which fire
  // `input` rather than discrete keydowns) still populate the boxes.
  const handleChange = (i, e) => {
    const raw = e.target.value.replace(/\D/g, '');
    if (!raw) return; // deletions are handled by handleKey (Backspace)
    if (raw.length > 1) {
      // Autofilled full code landed in one box — spread it across all six.
      onChange(raw.slice(0, 6));
      refs[Math.min(raw.length - 1, 5)].current.focus();
      return;
    }
    const next = digits.slice(); next[i] = raw;
    onChange(next.join(''));
    if (i < 5) refs[i + 1].current.focus();
  };

  const handlePaste = (e) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    onChange(pasted.padEnd(6, '').slice(0, 6));
    if (pasted.length > 0) refs[Math.min(pasted.length - 1, 5)].current.focus();
    e.preventDefault();
  };

  return (
    <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
      {digits.map((d, i) => (
        <input
          key={i}
          ref={refs[i]}
          type="text"
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          maxLength={1}
          value={d}
          onChange={(e) => handleChange(i, e)}
          onKeyDown={(e) => handleKey(i, e)}
          onPaste={handlePaste}
          id={`otp-digit-${i}`}
          aria-label={`Verification code digit ${i + 1} of 6`}
          className="focus:border-primary focus:ring-2 focus:ring-primary/20"
          style={{
            width: 48, height: 56, textAlign: 'center', fontSize: 24, fontWeight: 700,
            border: `2px solid ${d ? 'var(--primary, #3b82f6)' : '#e2e8f0'}`,
            borderRadius: 12, outline: 'none', background: 'transparent',
            transition: 'border-color 0.2s, box-shadow 0.2s',
          }}
        />
      ))}
    </div>
  );
}

/* ── shared UI atoms (must be at module scope – never inside a component) ── */
const Input = ({ icon, type, value, onChange, placeholder, id, required, autoComplete }) => (
  <div className="relative group">
    <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-primary transition-colors">
      {icon}
    </span>
    <input
      id={id}
      type={type}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      required={required}
      autoComplete={autoComplete}
      className="w-full pl-12 pr-4 py-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:ring-2 focus:ring-primary/25 focus:border-primary transition-all outline-none"
    />
  </div>
);

const ErrorBox = ({ msg }) => msg ? (
  <div role="alert" className="bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 p-3 rounded-lg text-sm text-center font-medium border border-red-200 dark:border-red-800">
    {msg}
  </div>
) : null;

const InfoBox = ({ msg }) => msg ? (
  <div aria-live="polite" className="bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 p-3 rounded-lg text-sm text-center font-medium border border-blue-200 dark:border-blue-800">
    {msg}
  </div>
) : null;

/* ── main component ───────────────────────────────────────────────────────── */
const Login = () => {
  const navigate = useNavigate();
  const { darkMode, toggleDarkMode } = useTheme();

  /* tab: 'login' | 'signup' */
  const [tab, setTab] = useState('login');

  /* ── login state ── */
  const [loginData, setLoginData] = useState({ email: '', password: '', remember: false });
  const [showLoginPw, setShowLoginPw] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);

  /* ── signup state ── */
  const [signupStep, setSignupStep] = useState('form'); // 'form' | 'otp' | 'done'
  const [signupData, setSignupData] = useState({ name: '', email: '', password: '', confirm: '' });
  const [showSignupPw, setShowSignupPw] = useState(false);
  const [signupError, setSignupError] = useState('');
  const [signupInfo, setSignupInfo] = useState('');
  const [signupLoading, setSignupLoading] = useState(false);
  const [otpValue, setOtpValue] = useState('');
  const [resendTimer, setResendTimer] = useState(0);

  const returnToLogin = () => {
    setTab('login');
    setSignupStep('form');
    setSignupError('');
    setSignupInfo('');
    setOtpValue('');
  };

  /* countdown timer for resend */
  useEffect(() => {
    if (resendTimer <= 0) return;
    const t = setTimeout(() => setResendTimer((v) => v - 1), 1000);
    return () => clearTimeout(t);
  }, [resendTimer]);

  /* ── login submit ── */
  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    if (!isValidEmail(loginData.email)) { setLoginError('Please enter a valid email address.'); return; }
    setLoginLoading(true);
    try {
      const res = await fetch(`${API}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginData.email, password: loginData.password }),
      });
      const data = await res.json();
      if (res.ok) {
        localStorage.setItem('token', data.token);
        localStorage.setItem('user', JSON.stringify(data.user));
        navigate('/dashboard');
      } else {
        setLoginError(data.error || 'Login failed');
      }
    } catch {
      setLoginError('Could not connect to server.');
    } finally {
      setLoginLoading(false);
    }
  };

  /* ── signup step 1 – send OTP ── */
  const handleSignupRequest = async (e) => {
    e.preventDefault();
    setSignupError('');

    if (!signupData.name.trim()) { setSignupError('Full name is required.'); return; }
    if (!isValidEmail(signupData.email)) { setSignupError('Please enter a valid email address.'); return; }
    if (signupData.password.length < 8) { setSignupError('Password must be at least 8 characters.'); return; }
    if (signupData.password !== signupData.confirm) { setSignupError('Passwords do not match.'); return; }

    setSignupLoading(true);
    try {
      const res = await fetch(`${API}/signup-request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: signupData.name, email: signupData.email, password: signupData.password }),
      });
      const data = await res.json();
      if (res.ok) {
        setSignupStep('otp');
        setSignupInfo(`A 6-digit code was sent to ${signupData.email}`);
        setResendTimer(60);
      } else {
        setSignupError(data.error || 'Failed to send code.');
      }
    } catch {
      setSignupError('Could not connect to server.');
    } finally {
      setSignupLoading(false);
    }
  };

  /* ── signup step 2 – verify OTP ── */
  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setSignupError('');
    if (otpValue.replace(/\D/g, '').length < 6) {
      setSignupError('Please enter all 6 digits of the verification code.');
      return;
    }
    setSignupLoading(true);
    try {
      const res = await fetch(`${API}/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: signupData.email, otp: otpValue }),
      });
      const data = await res.json();
      if (res.ok) {
        localStorage.setItem('token', data.token);
        localStorage.setItem('user', JSON.stringify(data.user));
        navigate('/dashboard');
      } else {
        setSignupError(data.error || 'Invalid code.');
      }
    } catch {
      setSignupError('Could not connect to server.');
    } finally {
      setSignupLoading(false);
    }
  };

  /* ── resend OTP ── */
  const handleResend = async () => {
    if (resendTimer > 0) return;
    setSignupError('');
    setSignupLoading(true);
    try {
      const res = await fetch(`${API}/signup-request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: signupData.name, email: signupData.email, password: signupData.password }),
      });
      const data = await res.json();
      if (res.ok) {
        setOtpValue('');
        setResendTimer(60);
        setSignupInfo('A new code has been sent.');
      } else {
        setSignupError(data.error || 'Could not resend code.');
      }
    } catch {
      setSignupError('Could not connect to server.');
    } finally {
      setSignupLoading(false);
    }
  };

  /* ── render ── */
  return (
    <div className="relative h-[100dvh] overflow-hidden flex flex-col bg-background-light dark:bg-background-dark text-slate-900 dark:text-slate-100">
      {/* soft aurora glow (decorative, non-interactive) */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 -left-24 w-[38rem] h-[38rem] rounded-full bg-primary/20 dark:bg-primary/25 blur-[130px]" />
        <div className="absolute top-1/3 -right-28 w-[34rem] h-[34rem] rounded-full bg-sky-400/15 dark:bg-indigo-500/20 blur-[130px]" />
      </div>
      {/* decorative hairline grid backdrop (theme-aware, non-interactive) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-70 dark:opacity-100"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(100,116,139,0.10) 1px, transparent 1px), linear-gradient(to bottom, rgba(100,116,139,0.10) 1px, transparent 1px)',
          backgroundSize: '44px 44px',
          maskImage: 'radial-gradient(100% 80% at 50% 0%, #000 30%, transparent 100%)',
          WebkitMaskImage: 'radial-gradient(100% 80% at 50% 0%, #000 30%, transparent 100%)',
        }}
      />

      {/* ── sticky top bar: brand (stays visible while the card scrolls) + theme toggle ── */}
      <header className="relative z-20 shrink-0 flex items-center justify-between h-16 px-5 sm:px-8 border-b border-slate-200/70 dark:border-slate-800/70 bg-background-light/70 dark:bg-background-dark/70 backdrop-blur-md">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-primary text-white flex items-center justify-center shadow-sm shadow-primary/30">
            <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 48 48" aria-hidden="true">
              <path d="M36.7273 44C33.9891 44 31.6043 39.8386 30.3636 33.69C29.123 39.8386 26.7382 44 24 44C21.2618 44 18.877 39.8386 17.6364 33.69C16.3957 39.8386 14.0109 44 11.2727 44C7.25611 44 4 35.0457 4 24C4 12.9543 7.25611 4 11.2727 4C14.0109 4 16.3957 8.16144 17.6364 14.31C18.877 8.16144 21.2618 4 24 4C26.7382 4 29.123 8.16144 30.3636 14.31C31.6043 8.16144 33.9891 4 36.7273 4C40.7439 4 44 12.9543 44 24C44 35.0457 40.7439 44 36.7273 44Z" />
            </svg>
          </div>
          <div className="leading-none">
            <p className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">CyberGuard</p>
            <p className="hidden sm:block text-[10px] font-mono uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400 mt-1">NVMS</p>
          </div>
        </div>
        <button
          onClick={toggleDarkMode}
          title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          className="w-10 h-10 flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
        >
          <span className="material-symbols-outlined text-[22px]">{darkMode ? 'light_mode' : 'dark_mode'}</span>
        </button>
      </header>

      <main className="relative z-10 flex-1 min-h-0 overflow-y-auto">
        <div className="min-h-full flex items-center justify-center px-4 py-8">
          <div className="w-full max-w-[420px]">

            {/* ── card ── */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl shadow-slate-900/[0.04] dark:shadow-black/30 p-7 sm:p-8">

              {/* ── LOGIN FORM ── */}
              {tab === 'login' && (
                <>
                  <div className="mb-6">
                    <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Sign in</h1>
                    <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">Welcome back. Enter your credentials to continue.</p>
                  </div>
                  <form onSubmit={handleLogin} className="space-y-5">
                    <ErrorBox msg={loginError} />
                    <div className="space-y-2">
                      <label htmlFor="login-email" className="block text-sm font-semibold text-slate-700 dark:text-slate-300">Email Address</label>
                      <Input
                        id="login-email"
                        icon="mail" type="email" placeholder="name@company.com" required
                        autoComplete="email"
                        value={loginData.email}
                        onChange={(e) => setLoginData({ ...loginData, email: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label htmlFor="login-password" className="block text-sm font-semibold text-slate-700 dark:text-slate-300">Password</label>
                        <button
                          type="button"
                          onClick={() => setLoginError('Password reset isn’t self-service yet — please contact your administrator to reset your password.')}
                          className="text-xs font-bold text-primary hover:underline"
                        >
                          Forgot password?
                        </button>
                      </div>
                      <div className="relative group">
                        <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-primary transition-colors">lock</span>
                        <input
                          id="login-password" type={showLoginPw ? 'text' : 'password'}
                          value={loginData.password}
                          onChange={(e) => setLoginData({ ...loginData, password: e.target.value })}
                          autoComplete="current-password"
                          className="w-full pl-12 pr-12 py-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:ring-2 focus:ring-primary/25 focus:border-primary transition-all outline-none"
                          placeholder="••••••••" required
                        />
                        <button type="button" onClick={() => setShowLoginPw(!showLoginPw)}
                          className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                          aria-label="Toggle password visibility">
                          <span className="material-symbols-outlined text-[20px]">{showLoginPw ? 'visibility_off' : 'visibility'}</span>
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <input type="checkbox" id="remember" checked={loginData.remember}
                        onChange={(e) => setLoginData({ ...loginData, remember: e.target.checked })}
                        className="w-4 h-4 rounded text-primary border-slate-300 dark:border-slate-700 bg-transparent focus:ring-offset-0 focus:ring-primary" />
                      <label htmlFor="remember" className="text-sm text-slate-600 dark:text-slate-400 cursor-pointer">Stay signed in for 30 days</label>
                    </div>
                    <button id="login-submit" type="submit" disabled={loginLoading}
                      className="w-full py-3.5 bg-primary text-white font-semibold rounded-lg shadow-sm shadow-primary/25 hover:bg-primary/90 motion-safe:active:scale-[0.99] disabled:opacity-60 disabled:pointer-events-none transition-all flex items-center justify-center gap-2">
                      {loginLoading
                        ? <span className="material-symbols-outlined animate-spin text-[20px]">progress_activity</span>
                        : <span className="material-symbols-outlined text-[20px]">login</span>}
                      {loginLoading ? 'Signing in…' : 'Sign in'}
                    </button>
                  </form>

                  <p className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
                    New to CyberGuard?{' '}
                    <button
                      type="button"
                      onClick={() => { setTab('signup'); setLoginError(''); setSignupError(''); setSignupStep('form'); setOtpValue(''); }}
                      className="font-semibold text-primary hover:underline"
                    >
                      Create an account
                    </button>
                  </p>
                </>
              )}

              {/* ── SIGNUP FORM ── */}
              {tab === 'signup' && signupStep === 'form' && (
                <>
                  <div className="mb-6">
                    <button
                      type="button"
                      onClick={returnToLogin}
                      className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500 dark:text-slate-400 hover:text-primary transition-colors"
                    >
                      <span className="material-symbols-outlined text-[18px]">arrow_back</span>
                      Back to sign in
                    </button>
                    <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Create your account</h1>
                    <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">We’ll send a verification code to your email.</p>
                  </div>
                  <form onSubmit={handleSignupRequest} className="space-y-5">
                    <ErrorBox msg={signupError} />

                    {/* Name */}
                    <div className="space-y-2">
                      <label htmlFor="signup-name" className="block text-sm font-semibold text-slate-700 dark:text-slate-300">Full Name</label>
                      <Input id="signup-name" icon="person" type="text" placeholder="Jane Smith" required
                        autoComplete="name"
                        value={signupData.name}
                        onChange={(e) => setSignupData({ ...signupData, name: e.target.value })} />
                    </div>

                    {/* Email */}
                    <div className="space-y-2">
                      <label htmlFor="signup-email" className="block text-sm font-semibold text-slate-700 dark:text-slate-300">Email Address</label>
                      <Input id="signup-email" icon="mail" type="email" placeholder="name@company.com" required
                        autoComplete="email"
                        value={signupData.email}
                        onChange={(e) => setSignupData({ ...signupData, email: e.target.value })} />
                    </div>

                    {/* Password */}
                    <div className="space-y-2">
                      <label htmlFor="signup-password" className="block text-sm font-semibold text-slate-700 dark:text-slate-300">Password <span className="font-normal text-slate-400">(min. 8 characters)</span></label>
                      <div className="relative group">
                        <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-primary transition-colors">lock</span>
                        <input id="signup-password" type={showSignupPw ? 'text' : 'password'}
                          value={signupData.password}
                          onChange={(e) => setSignupData({ ...signupData, password: e.target.value })}
                          autoComplete="new-password"
                          className="w-full pl-12 pr-12 py-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:ring-2 focus:ring-primary/25 focus:border-primary transition-all outline-none"
                          placeholder="••••••••" required minLength={8} />
                        <button type="button" onClick={() => setShowSignupPw(!showSignupPw)}
                          className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                          aria-label="Toggle password visibility">
                          <span className="material-symbols-outlined text-[20px]">{showSignupPw ? 'visibility_off' : 'visibility'}</span>
                        </button>
                      </div>
                      <PasswordStrength password={signupData.password} />
                    </div>

                    {/* Confirm */}
                    <div className="space-y-2">
                      <label htmlFor="signup-confirm" className="block text-sm font-semibold text-slate-700 dark:text-slate-300">Confirm Password</label>
                      <div className="relative group">
                        <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-primary transition-colors">lock_reset</span>
                        <input id="signup-confirm" type="password"
                          value={signupData.confirm}
                          onChange={(e) => setSignupData({ ...signupData, confirm: e.target.value })}
                          autoComplete="new-password"
                          className={`w-full pl-12 pr-4 py-3 bg-slate-50 dark:bg-slate-800/60 border rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:ring-2 focus:ring-primary/25 focus:border-primary transition-all outline-none ${
                            signupData.confirm && signupData.confirm !== signupData.password
                              ? 'border-red-400 dark:border-red-500'
                              : 'border-slate-200 dark:border-slate-700'
                          }`}
                          placeholder="••••••••" required />
                      </div>
                      {signupData.confirm && signupData.confirm !== signupData.password && (
                        <p className="text-xs text-red-500 font-medium">Passwords do not match.</p>
                      )}
                    </div>

                    <button id="signup-submit" type="submit" disabled={signupLoading}
                      className="w-full py-3.5 bg-primary text-white font-semibold rounded-lg shadow-sm shadow-primary/25 hover:bg-primary/90 motion-safe:active:scale-[0.99] disabled:opacity-60 disabled:pointer-events-none transition-all flex items-center justify-center gap-2">
                      {signupLoading
                        ? <span className="material-symbols-outlined animate-spin text-[20px]">progress_activity</span>
                        : <span className="material-symbols-outlined text-[20px]">send</span>}
                      {signupLoading ? 'Sending code…' : 'Send Verification Code'}
                    </button>
                  </form>
                </>
              )}

              {/* ── OTP VERIFICATION STEP ── */}
              {tab === 'signup' && signupStep === 'otp' && (
                <>
                  <div className="mb-6 text-center">
                    <button
                      type="button"
                      onClick={returnToLogin}
                      className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500 dark:text-slate-400 hover:text-primary transition-colors"
                    >
                      <span className="material-symbols-outlined text-[18px]">arrow_back</span>
                      Back to sign in
                    </button>
                    <div className="w-14 h-14 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
                      <span className="material-symbols-outlined text-primary text-3xl">mark_email_read</span>
                    </div>
                    <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Check your email</h1>
                    <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">{signupInfo}</p>
                  </div>

                  <form onSubmit={handleVerifyOtp} className="space-y-6">
                    <ErrorBox msg={signupError} />

                    <div className="space-y-3">
                      <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 text-center">
                        Enter 6-digit code
                      </label>
                      <OtpInput value={otpValue} onChange={setOtpValue} />
                    </div>

                    <button id="otp-submit" type="submit" disabled={signupLoading || otpValue.replace(/\D/g, '').length < 6}
                      className="w-full py-3.5 bg-primary text-white font-semibold rounded-lg shadow-sm shadow-primary/25 hover:bg-primary/90 motion-safe:active:scale-[0.99] disabled:opacity-60 disabled:pointer-events-none transition-all flex items-center justify-center gap-2">
                      {signupLoading
                        ? <span className="material-symbols-outlined animate-spin text-[20px]">progress_activity</span>
                        : <span className="material-symbols-outlined text-[20px]">verified_user</span>}
                      {signupLoading ? 'Verifying…' : 'Verify & Create Account'}
                    </button>

                    <div className="text-center">
                      <button
                        type="button" id="otp-resend"
                        onClick={handleResend}
                        disabled={resendTimer > 0 || signupLoading}
                        className="text-sm font-semibold text-primary hover:underline disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {resendTimer > 0 ? `Resend code in ${resendTimer}s` : 'Resend code'}
                      </button>
                      <span className="text-slate-400 mx-2">·</span>
                      <button type="button" onClick={() => { setSignupStep('form'); setSignupError(''); setOtpValue(''); }}
                        className="text-sm font-semibold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300">
                        Change email
                      </button>
                    </div>
                  </form>
                </>
              )}

            </div>
            {/* ── end card ── */}

            {/* trust / meta line */}
            <p className="mt-6 text-center text-xs text-slate-500 dark:text-slate-400">
              © {new Date().getFullYear()} CyberGuard · Secured with AES-256 · v1.0.0
            </p>
          </div>
        </div>
      </main>
    </div>
  );
};

export default Login;
