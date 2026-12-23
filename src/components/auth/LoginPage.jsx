import React, { useEffect, useState } from 'react';
import { useLibrary } from '../../context/LibraryContext';
import { getFreeSeats, parseQrPayload } from '../../utils/library';
import { fetchPublicStats } from '../../utils/dbSync';
import {
  completePasswordReset,
  requestPasswordResetOtp,
  verifyPasswordResetOtp,
} from '../../utils/emailService';
import loginHero from '../../assets/login-hero.jpg';

function BrandBookIcon() {
  return (
    <svg className="ln-brand-svg" viewBox="0 0 40 34" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="lnBookGrad" x1="0" y1="0" x2="40" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#a78bfa" />
          <stop offset="100%" stopColor="#6366f1" />
        </linearGradient>
      </defs>
      <path
        d="M20 7.5C16.8 4.9 12.2 3.8 6.5 4.2C5.1 4.3 4 5.4 4 6.8V26.2C4 27.6 5.2 28.7 6.6 28.6C12.2 28.3 16.7 29.4 20 31.8C23.3 29.4 27.8 28.3 33.4 28.6C34.8 28.7 36 27.6 36 26.2V6.8C36 5.4 34.9 4.3 33.5 4.2C27.8 3.8 23.2 4.9 20 7.5Z"
        fill="url(#lnBookGrad)"
        fillOpacity="0.92"
        stroke="#e9d5ff"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M20 7.5V31.5M9.5 11C12.8 11 15.6 11.7 17.5 12.9M9.5 16.5C12.8 16.5 15.6 17.2 17.5 18.4M30.5 11C27.2 11 24.4 11.7 22.5 12.9M30.5 16.5C27.2 16.5 24.4 17.2 22.5 18.4"
        stroke="#ffffff"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CalendarStatIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="5" width="18" height="16" rx="2.5" />
      <path d="M16 3v4M8 3v4M3 10h18" />
      <path d="M8 14h2M14 14h2M8 18h2" />
    </svg>
  );
}

function CheckInStatIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

function UsersStatIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="3.5" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.85" />
      <path d="M16.5 3.6a3.5 3.5 0 0 1 0 6.8" />
    </svg>
  );
}

function GradCapFilledIcon() {
  return (
    <svg viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="lnCapGrad" x1="4" y1="6" x2="32" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#8b5cf6" />
          <stop offset="100%" stopColor="#4f46e5" />
        </linearGradient>
      </defs>
      <path d="M18 6L3 13.5L18 21L33 13.5L18 6Z" fill="url(#lnCapGrad)" />
      <path d="M9.5 17.5V23.2C9.5 25.4 13.3 27.6 18 27.6C22.7 27.6 26.5 25.4 26.5 23.2V17.5L18 21.8L9.5 17.5Z" fill="url(#lnCapGrad)" fillOpacity="0.88" />
      <path d="M31 14.5V22.5" stroke="#7c3aed" strokeWidth="2.1" strokeLinecap="round" />
      <circle cx="31" cy="23.8" r="1.7" fill="#7c3aed" />
    </svg>
  );
}

function FieldUserIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="8" r="3.8" />
      <path d="M5 19.5c0-3.3 3.1-5.5 7-5.5s7 2.2 7 5.5" />
    </svg>
  );
}

function FieldLockIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" />
      <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
      <circle cx="12" cy="15.5" r="1.2" fill="currentColor" stroke="none" />
    </svg>
  );
}

function EyeIcon({ off }) {
  if (off) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M17.94 17.94A10.1 10.1 0 0 1 12 20c-6 0-10-8-10-8a18.5 18.5 0 0 1 5.06-5.94" />
        <path d="M9.9 4.24A9.2 9.2 0 0 1 12 4c6 0 10 8 10 8a18.5 18.5 0 0 1-2.16 3.19" />
        <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
        <path d="M3 3l18 18" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 12s3.8-7 10-7 10 7 10 7-3.8 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function SignInArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" />
      <path d="M10 16l4-4-4-4" />
      <path d="M3 12h11" />
    </svg>
  );
}

function ShieldCheckIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2.5L4.5 5.8v5.5c0 4.8 3.2 9.1 7.5 10.4 4.3-1.3 7.5-5.6 7.5-10.4V5.8L12 2.5z" />
      <path d="M9 12.2l2 2 4-4.2" />
    </svg>
  );
}

function FieldMailIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="M4 7l8 6 8-6" />
    </svg>
  );
}

export function LoginPage() {
  const { state, login, pendingQr, refreshFromDb, showToast } = useLibrary();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);

  // Forgot password with Email OTP states
  const [fpStep, setFpStep] = useState(null); // null | 'email' | 'otp' | 'reset'
  const [fpEmail, setFpEmail] = useState('');
  const [fpOtp, setFpOtp] = useState('');
  const [fpAccounts, setFpAccounts] = useState([]);
  const [fpAccountKey, setFpAccountKey] = useState('');
  const [fpNewPw, setFpNewPw] = useState('');
  const [fpConfirmPw, setFpConfirmPw] = useState('');
  const [fpShowPw, setFpShowPw] = useState(false);
  const [fpBusy, setFpBusy] = useState(false);
  const [fpError, setFpError] = useState('');

  const pendingParsed = pendingQr ? parseQrPayload(pendingQr) : null;
  const [publicFreeCount, setPublicFreeCount] = useState(null);

  useEffect(() => {
    let alive = true;
    fetchPublicStats().then((res) => {
      if (alive && res?.ok && typeof res.freeSeatsCount === 'number') {
        setPublicFreeCount(res.freeSeatsCount);
      }
    });
    return () => {
      alive = false;
    };
  }, []);

  const freeFullCount =
    publicFreeCount !== null
      ? publicFreeCount
      : getFreeSeats(state.seats, state.students, state.plans, 'full').length;

  const handleSubmit = (e) => {
    e.preventDefault();
    login(username, password);
  };

  const openForgot = () => {
    setFpStep('email');
    setFpEmail(username.includes('@') ? username.trim() : '');
    setFpOtp('');
    setFpAccounts([]);
    setFpAccountKey('');
    setFpNewPw('');
    setFpConfirmPw('');
    setFpShowPw(false);
    setFpError('');
  };

  const closeForgot = () => {
    setFpStep(null);
    setFpError('');
    setFpBusy(false);
  };

  const handleSendOtp = async (e) => {
    if (e) e.preventDefault();
    const cleanEmail = fpEmail.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setFpError('Please enter your registered email address.');
      return;
    }
    setFpBusy(true);
    setFpError('');
    const res = await requestPasswordResetOtp(cleanEmail);
    setFpBusy(false);
    if (!res.ok) {
      setFpError(res.error || 'Could not send OTP.');
      return;
    }
    setFpAccounts(res.accounts || []);
    setFpAccountKey(res.accounts?.[0]?.key || '');
    setFpOtp('');
    setFpStep('otp');
    showToast(`OTP sent to ${cleanEmail}`);
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    const cleanOtp = fpOtp.trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      setFpError('Enter the 6-digit OTP sent to your email.');
      return;
    }
    setFpBusy(true);
    setFpError('');
    const res = await verifyPasswordResetOtp(fpEmail.trim(), cleanOtp);
    setFpBusy(false);
    if (!res.ok) {
      setFpError(res.error || 'Invalid OTP.');
      return;
    }
    if (res.accounts?.length) {
      setFpAccounts(res.accounts);
      setFpAccountKey(res.accounts[0].key);
    }
    setFpNewPw('');
    setFpConfirmPw('');
    setFpStep('reset');
    showToast('OTP verified! Set your new password.');
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    const cleanNew = fpNewPw.trim();
    if (cleanNew.length < 4) {
      setFpError('New password must be at least 4 characters.');
      return;
    }
    if (cleanNew !== fpConfirmPw.trim()) {
      setFpError('New password and confirm password do not match.');
      return;
    }
    setFpBusy(true);
    setFpError('');
    const res = await completePasswordReset({
      email: fpEmail.trim(),
      otp: fpOtp.trim(),
      newPassword: cleanNew,
      accountKey: fpAccountKey,
    });
    if (!res.ok) {
      setFpBusy(false);
      setFpError(res.error || 'Could not reset password.');
      return;
    }
    await refreshFromDb();
    setFpBusy(false);
    if (res.loginId) setUsername(res.loginId);
    setPassword('');
    setFpStep(null);
    showToast('Password updated! Please sign in with your new password.');
  };

  return (
    <div id="login">
      <div className="ln-full">
        {/* FULL-SCREEN HERO ARTWORK */}
        <img src={loginHero} alt="" className="ln-hero-bg" aria-hidden="true" />
        <div className="ln-hero-overlay" aria-hidden="true" />

        <div className="ln-stage">
          {/* LEFT HERO CONTENT */}
          <div className="ln-art">
            <div className="ln-brand">
              <div className="ln-brand-icon">
                <BrandBookIcon />
              </div>
              <span className="ln-brand-sep" aria-hidden="true" />
              <div className="ln-brand-text">
                <strong>Library ERP</strong>
                <span>Smart Library Management</span>
              </div>
            </div>

            <div className="ln-copy">
              <h2>
                Your seat is
                <span className="ln-gradient-word">
                  waiting.
                  <svg className="ln-swoosh" viewBox="0 0 220 18" fill="none" aria-hidden="true">
                    <path
                      d="M4 13C66 4 148 2 216 9"
                      stroke="url(#lnSwooshGrad)"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                    />
                    <defs>
                      <linearGradient id="lnSwooshGrad" x1="4" y1="10" x2="216" y2="9" gradientUnits="userSpaceOnUse">
                        <stop offset="0%" stopColor="#a78bfa" stopOpacity="0.95" />
                        <stop offset="55%" stopColor="#6366f1" stopOpacity="0.78" />
                        <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                  </svg>
                </span>
              </h2>
              <p>
                Check in with a quick scan, see which seats are free and keep track
                of your plan.
              </p>

              <div className="ln-glass">
                <div className="ln-stat">
                  <span className="ln-stat-ic pu">
                    <CalendarStatIcon />
                  </span>
                  <div>
                    <b>{freeFullCount}</b>
                    <span>Seats free today</span>
                  </div>
                </div>
                <div className="ln-stat">
                  <span className="ln-stat-ic bl">
                    <CheckInStatIcon />
                  </span>
                  <div>
                    <b>30 sec</b>
                    <span>Check-in time</span>
                  </div>
                </div>
                <div className="ln-stat">
                  <span className="ln-stat-ic gn">
                    <UsersStatIcon />
                  </span>
                  <div>
                    <b>7 days</b>
                    <span>Expiry reminder</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT FLOATING GLASS LOGIN CARD */}
          <div className="ln-form">
            <div className="ln-card-glow" aria-hidden="true" />

            {fpStep === null ? (
              <form className="ln-card" onSubmit={handleSubmit} noValidate>
                <div className="ln-card-head">
                  <div className="ln-head-badge">
                    <GradCapFilledIcon />
                  </div>
                  <div className="ln-head-copy">
                    <h1>Welcome back</h1>
                    <div className="ln-head-sub">
                      Sign in to continue to your account
                      <svg className="ln-sub-swoosh" viewBox="0 0 96 10" fill="none" aria-hidden="true">
                        <path
                          d="M2 7C30 2 66 2 94 5.5"
                          stroke="#7c5dfa"
                          strokeWidth="2.3"
                          strokeLinecap="round"
                          strokeOpacity="0.72"
                        />
                      </svg>
                    </div>
                  </div>
                </div>

                <div className="ln-fields">
                  {pendingParsed && (
                    <div className="ln-qr-banner" role="status">
                      <strong>
                        {pendingParsed.type === 'seat'
                          ? `Seat ${pendingParsed.seat} QR Scanned`
                          : 'Desk QR Scanned'}
                      </strong>
                      <span>
                        Sign in once to mark Entry / Exit. Your login stays active until you log out.
                      </span>
                    </div>
                  )}

                  <label className="ln-f" htmlFor="lu">
                    <span>ID, Mobile, Email or Username</span>
                    <div className="ln-input-wrap">
                      <FieldUserIcon />
                      <input
                        id="lu"
                        autoComplete="username"
                        placeholder="Enter ID, mobile, email or username"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        autoFocus
                      />
                    </div>
                  </label>

                  <label className="ln-f" htmlFor="lw">
                    <div className="ln-f-row">
                      <span>Password</span>
                      <button
                        type="button"
                        className="ln-forgot-btn"
                        onClick={openForgot}
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="ln-input-wrap">
                      <FieldLockIcon />
                      <input
                        id="lw"
                        type={showPw ? 'text' : 'password'}
                        autoComplete="current-password"
                        placeholder="Enter your password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                      <button
                        type="button"
                        className="ln-eye"
                        onClick={() => setShowPw((v) => !v)}
                        aria-label={showPw ? 'Hide password' : 'Show password'}
                      >
                        <EyeIcon off={showPw} />
                      </button>
                    </div>
                  </label>
                </div>

                <button type="submit" className="ln-submit">
                  <SignInArrowIcon />
                  <span>Sign In</span>
                </button>

                <div className="ln-auto-note">
                  <ShieldCheckIcon />
                  <span>Auto-detects Admin, Student &amp; Main Admin</span>
                </div>
              </form>
            ) : fpStep === 'email' ? (
              <form className="ln-card" onSubmit={handleSendOtp} noValidate>
                <div className="ln-card-head">
                  <div className="ln-head-badge">
                    <GradCapFilledIcon />
                  </div>
                  <div className="ln-head-copy">
                    <h1>Forgot password</h1>
                    <div className="ln-head-sub">
                      Enter your registered email to receive OTP
                    </div>
                  </div>
                </div>

                <div className="ln-fields">
                  {fpError && <div className="ln-fp-err">{fpError}</div>}

                  <label className="ln-f" htmlFor="fp-email">
                    <span>Registered Email</span>
                    <div className="ln-input-wrap">
                      <FieldMailIcon />
                      <input
                        id="fp-email"
                        type="email"
                        autoComplete="email"
                        placeholder="you@example.com"
                        value={fpEmail}
                        onChange={(e) => setFpEmail(e.target.value)}
                        autoFocus
                      />
                    </div>
                  </label>
                </div>

                <button type="submit" className="ln-submit" disabled={fpBusy}>
                  <span>{fpBusy ? 'Sending OTP...' : 'Send OTP'}</span>
                </button>

                <button
                  type="button"
                  className="ln-back-btn"
                  onClick={closeForgot}
                >
                  ← Back to Sign In
                </button>
              </form>
            ) : fpStep === 'otp' ? (
              <form className="ln-card" onSubmit={handleVerifyOtp} noValidate>
                <div className="ln-card-head">
                  <div className="ln-head-badge">
                    <GradCapFilledIcon />
                  </div>
                  <div className="ln-head-copy">
                    <h1>Verify OTP</h1>
                    <div className="ln-head-sub">
                      Enter 6-digit code sent to {fpEmail}
                    </div>
                  </div>
                </div>

                <div className="ln-fields">
                  {fpError && <div className="ln-fp-err">{fpError}</div>}

                  <label className="ln-f" htmlFor="fp-otp">
                    <div className="ln-f-row">
                      <span>Email OTP</span>
                      <button
                        type="button"
                        className="ln-forgot-btn"
                        disabled={fpBusy}
                        onClick={() => handleSendOtp()}
                      >
                        Resend OTP
                      </button>
                    </div>
                    <div className="ln-input-wrap">
                      <FieldLockIcon />
                      <input
                        id="fp-otp"
                        className="ln-otp-input"
                        inputMode="numeric"
                        maxLength={6}
                        placeholder="6-digit OTP"
                        value={fpOtp}
                        onChange={(e) => setFpOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        autoFocus
                      />
                    </div>
                  </label>
                </div>

                <button type="submit" className="ln-submit" disabled={fpBusy}>
                  <span>{fpBusy ? 'Verifying...' : 'Verify OTP'}</span>
                </button>

                <button
                  type="button"
                  className="ln-back-btn"
                  onClick={() => {
                    setFpError('');
                    setFpStep('email');
                  }}
                >
                  ← Change Email
                </button>
              </form>
            ) : (
              <form className="ln-card" onSubmit={handleResetPassword} noValidate>
                <div className="ln-card-head">
                  <div className="ln-head-badge">
                    <GradCapFilledIcon />
                  </div>
                  <div className="ln-head-copy">
                    <h1>New password</h1>
                    <div className="ln-head-sub">
                      OTP verified · set your new password
                    </div>
                  </div>
                </div>

                <div className="ln-fields">
                  {fpError && <div className="ln-fp-err">{fpError}</div>}

                  {fpAccounts.length > 1 ? (
                    <label className="ln-f" htmlFor="fp-acc">
                      <span>Select Account</span>
                      <select
                        id="fp-acc"
                        className="ln-fp-select"
                        value={fpAccountKey}
                        onChange={(e) => setFpAccountKey(e.target.value)}
                      >
                        {fpAccounts.map((acc) => (
                          <option key={acc.key} value={acc.key}>
                            {acc.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : fpAccounts[0] ? (
                    <div className="ln-fp-note">
                      Account: <strong>{fpAccounts[0].label}</strong>
                    </div>
                  ) : null}

                  <label className="ln-f" htmlFor="fp-new-pw">
                    <span>New Password</span>
                    <div className="ln-input-wrap">
                      <FieldLockIcon />
                      <input
                        id="fp-new-pw"
                        type={fpShowPw ? 'text' : 'password'}
                        placeholder="Minimum 4 characters"
                        value={fpNewPw}
                        onChange={(e) => setFpNewPw(e.target.value)}
                        autoFocus
                      />
                      <button
                        type="button"
                        className="ln-eye"
                        onClick={() => setFpShowPw((v) => !v)}
                        aria-label={fpShowPw ? 'Hide password' : 'Show password'}
                      >
                        <EyeIcon off={fpShowPw} />
                      </button>
                    </div>
                  </label>

                  <label className="ln-f" htmlFor="fp-confirm-pw">
                    <span>Confirm New Password</span>
                    <div className="ln-input-wrap">
                      <FieldLockIcon />
                      <input
                        id="fp-confirm-pw"
                        type={fpShowPw ? 'text' : 'password'}
                        placeholder="Re-enter new password"
                        value={fpConfirmPw}
                        onChange={(e) => setFpConfirmPw(e.target.value)}
                      />
                    </div>
                  </label>
                </div>

                <button type="submit" className="ln-submit" disabled={fpBusy}>
                  <span>{fpBusy ? 'Saving...' : 'Save New Password'}</span>
                </button>

                <button
                  type="button"
                  className="ln-back-btn"
                  onClick={closeForgot}
                >
                  ← Back to Sign In
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
