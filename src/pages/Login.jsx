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
      className="w-full pl-12 pr-4 py-3.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all outline-none"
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
    <div className="h-[100dvh] overflow-hidden flex flex-col bg-background-light dark:bg-background-dark">
      {/* ── header ── */}
      <header className="flex-shrink-0 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-4 lg:px-10">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 text-primary">
            <svg fill="currentColor" viewBox="0 0 48 48">
              <path d="M36.7273 44C33.9891 44 31.6043 39.8386 30.3636 33.69C29.123 39.8386 26.7382 44 24 44C21.2618 44 18.877 39.8386 17.6364 33.69C16.3957 39.8386 14.0109 44 11.2727 44C7.25611 44 4 35.0457 4 24C4 12.9543 7.25611 4 11.2727 4C14.0109 4 16.3957 8.16144 17.6364 14.31C18.877 8.16144 21.2618 4 24 4C26.7382 4 29.123 8.16144 30.3636 14.31C31.6043 8.16144 33.9891 4 36.7273 4C40.7439 4 44 12.9543 44 24C44 35.0457 40.7439 44 36.7273 44Z" />
            </svg>
          </div>
          <h2 className="text-xl font-bold tracking-tight">CyberGuard</h2>
        </div>
        <button
          onClick={toggleDarkMode}
          className="flex items-center gap-2 px-4 py-2 bg-slate-100 dark:bg-slate-800 rounded-lg text-sm font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
        >
          <span className="material-symbols-outlined">{darkMode ? 'light_mode' : 'dark_mode'}</span>
          {darkMode ? 'Light Mode' : 'Dark Mode'}
        </button>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto">
        <div className="flex w-full min-h-full">
          {/* ── left panel ── */}
          <div className="hidden lg:flex lg:w-1/2 flex-col justify-center px-12 xl:px-24 bg-primary/5 dark:bg-primary/10 relative overflow-hidden">
            <div className="relative z-10">
              <div className="mb-8 p-4 bg-primary/20 rounded-2xl w-fit">
                <span className="material-symbols-outlined text-primary text-5xl">shield_lock</span>
              </div>
              <h1 className="text-4xl xl:text-5xl font-black leading-tight tracking-tight mb-6">
                Secure Network <br /> Monitoring
              </h1>
              <p className="text-lg text-slate-600 dark:text-slate-400 max-w-md leading-relaxed">
                Access your vulnerability scanning dashboard and monitor real-time threats with
                enterprise-grade security protocols.
              </p>
              <div className="grid grid-cols-2 gap-4 mt-12">
                <div className="p-4 bg-white/50 dark:bg-slate-800/50 backdrop-blur rounded-xl border border-slate-200 dark:border-slate-700">
                  <p className="text-xs uppercase tracking-wider font-bold text-slate-500 mb-1">Threats Blocked</p>
                  <p className="text-2xl font-bold text-primary">1.2M+</p>
                </div>
                <div className="p-4 bg-white/50 dark:bg-slate-800/50 backdrop-blur rounded-xl border border-slate-200 dark:border-slate-700">
                  <p className="text-xs uppercase tracking-wider font-bold text-slate-500 mb-1">Uptime</p>
                  <p className="text-2xl font-bold text-primary">99.99%</p>
                </div>
              </div>
            </div>
            <div className="absolute -bottom-24 -left-24 w-96 h-96 bg-primary/10 rounded-full blur-3xl" />
          </div>

          {/* ── right panel ── */}
          <div className="w-full lg:w-1/2 flex items-start justify-center px-6 py-8 sm:py-10 lg:px-12 lg:py-12">
            <div className="max-w-md w-full">

              {/* ── tab switcher ── */}
              <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl mb-8">
                {['login', 'signup'].map((t) => (
                  <button
                    key={t}
                    id={`tab-${t}`}
                    onClick={() => { setTab(t); setLoginError(''); setSignupError(''); setSignupStep('form'); setOtpValue(''); }}
                    className={`flex-1 py-2.5 text-sm font-semibold rounded-lg transition-all ${
                      tab === t
                        ? 'bg-white dark:bg-slate-900 shadow text-primary'
                        : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                    }`}
                  >
                    {t === 'login' ? 'Sign In' : 'Create Account'}
                  </button>
                ))}
              </div>

              {/* ── LOGIN FORM ── */}
              {tab === 'login' && (
                <>
                  <div className="mb-8">
                    <h2 className="text-3xl font-bold mb-2">Welcome back</h2>
                    <p className="text-slate-600 dark:text-slate-400">Enter your credentials to access the terminal.</p>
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
                          className="w-full pl-12 pr-12 py-3.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all outline-none"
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
                      className="w-full py-4 bg-primary text-white font-bold rounded-xl shadow-lg shadow-primary/20 hover:bg-primary/90 disabled:opacity-60 transition-all flex items-center justify-center gap-2">
                      {loginLoading
                        ? <span className="material-symbols-outlined animate-spin text-[20px]">progress_activity</span>
                        : <span className="material-symbols-outlined text-[20px]">login</span>}
                      {loginLoading ? 'Signing in…' : 'Sign In to Dashboard'}
                    </button>
                  </form>
                </>
              )}

              {/* ── SIGNUP FORM ── */}
              {tab === 'signup' && signupStep === 'form' && (
                <>
                  <div className="mb-8">
                    <button
                      type="button"
                      onClick={returnToLogin}
                      className="mb-4 inline-flex items-center gap-2 text-sm font-bold text-slate-500 hover:text-primary transition-colors"
                    >
                      <span className="material-symbols-outlined text-[18px]">arrow_back</span>
                      Back to Sign In
                    </button>
                    <h2 className="text-3xl font-bold mb-2">Create your account</h2>
                    <p className="text-slate-600 dark:text-slate-400">A verification code will be sent to your email.</p>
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
                          className="w-full pl-12 pr-12 py-3.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all outline-none"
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
                          className={`w-full pl-12 pr-4 py-3.5 bg-slate-50 dark:bg-slate-900 border rounded-xl focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all outline-none ${
                            signupData.confirm && signupData.confirm !== signupData.password
                              ? 'border-red-400 dark:border-red-500'
                              : 'border-slate-200 dark:border-slate-800'
                          }`}
                          placeholder="••••••••" required />
                      </div>
                      {signupData.confirm && signupData.confirm !== signupData.password && (
                        <p className="text-xs text-red-500 font-medium">Passwords do not match.</p>
                      )}
                    </div>

                    <button id="signup-submit" type="submit" disabled={signupLoading}
                      className="w-full py-4 bg-primary text-white font-bold rounded-xl shadow-lg shadow-primary/20 hover:bg-primary/90 disabled:opacity-60 transition-all flex items-center justify-center gap-2">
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
                  <div className="mb-8 text-center">
                    <button
                      type="button"
                      onClick={returnToLogin}
                      className="mb-4 inline-flex items-center gap-2 text-sm font-bold text-slate-500 hover:text-primary transition-colors"
                    >
                      <span className="material-symbols-outlined text-[18px]">arrow_back</span>
                      Back to Sign In
                    </button>
                    <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
                      <span className="material-symbols-outlined text-primary text-4xl">mark_email_read</span>
                    </div>
                    <h2 className="text-3xl font-bold mb-2">Check your email</h2>
                    <p className="text-slate-600 dark:text-slate-400">{signupInfo}</p>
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
                      className="w-full py-4 bg-primary text-white font-bold rounded-xl shadow-lg shadow-primary/20 hover:bg-primary/90 disabled:opacity-60 transition-all flex items-center justify-center gap-2">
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
          </div>
        </div>
      </main>

      <footer className="flex-shrink-0 p-6 text-center border-t border-slate-200 dark:border-slate-800">
        <p className="text-xs text-slate-500 dark:text-slate-600">
          © {new Date().getFullYear()} CyberGuard Infrastructure Inc. All rights reserved. Secured by 256-bit AES Encryption.
        </p>
      </footer>
    </div>
  );
};

export default Login;
