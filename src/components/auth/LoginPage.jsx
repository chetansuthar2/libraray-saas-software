import React, { useState } from 'react';
import { useLibrary } from '../../context/LibraryContext';
import { getFreeSeats } from '../../utils/library';
import { BookIcon, UserIcon, LockIcon, SunIcon, MoonIcon } from '../common/Icons';

const SHELF_COLORS = [
  '#c9902e',
  '#2f6f73',
  '#8b3a3a',
  '#3b4f7a',
  '#d8cdb6',
  '#5b7a4f',
  '#a4562f',
  '#26364f',
];

export function LoginPage() {
  const { state, loginRole, setLoginRole, login, demoLogin, theme, toggleTheme } = useLibrary();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);

  const isAdmin = loginRole === 'admin';
  const freeFullCount = getFreeSeats(
    state.seats,
    state.students,
    state.plans,
    'full'
  ).length;

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      login(username, password);
    }
  };

  return (
    <div id="login">
      <div className="ln">
        <div className="ln-art">
          <div className="logo">
            <i>
              <BookIcon />
            </i>
            <div>
              Library ERP
              <span className="logo-sub">Study Hall Suite</span>
            </div>
          </div>
          <h2>Your seat is waiting.</h2>
          <p>
            Check in with a quick scan, see which seats are free and keep track
            of your plan.
          </p>
          <div className="ln-glass">
            <div>
              <b>{freeFullCount}</b>
              <span>seats free for a full day</span>
            </div>
            <div>
              <b>30 sec</b>
              <span>rotating QR codes</span>
            </div>
            <div>
              <b>7 days</b>
              <span>expiry reminders</span>
            </div>
          </div>
          <div className="ln-shelf">
            {Array.from({ length: 26 }, (_, i) => (
              <i
                key={i}
                style={{
                  height: `${70 + ((i * 37) % 90)}px`,
                  flex: 1 + (i % 3),
                  background: SHELF_COLORS[(i * 5) % 8],
                }}
              />
            ))}
          </div>
        </div>

        <div className="ln-form">
          <div className="ln-card">
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <h1>Welcome back</h1>
                <div className="sub">
                  Sign in to your {isAdmin ? 'admin desk' : 'student account'}.
                </div>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={toggleTheme}
                title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              >
                {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
              </button>
            </div>

            <div className="ln-roles">
              <button
                type="button"
                className={isAdmin ? '' : 'on'}
                onClick={() => setLoginRole('student')}
              >
                <UserIcon />
                Student
                <small>Check in, plan, history</small>
              </button>
              <button
                type="button"
                className={isAdmin ? 'on' : ''}
                onClick={() => setLoginRole('admin')}
              >
                <LockIcon />
                Admin
                <small>Manage the library</small>
              </button>
            </div>

            <label className="ln-f">
              {isAdmin ? 'Username' : 'Student ID or mobile'}
              <UserIcon />
              <input
                id="lu"
                autoComplete="username"
                placeholder={isAdmin ? 'admin' : 'LIB1002 or 10-digit mobile'}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                onKeyDown={handleKeyDown}
              />
            </label>

            <label className="ln-f">
              Password
              <LockIcon />
              <input
                id="lw"
                type={showPw ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Enter password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={handleKeyDown}
              />
              <button
                type="button"
                className="ln-eye"
                onClick={() => setShowPw((v) => !v)}
              >
                {showPw ? 'Hide' : 'Show'}
              </button>
            </label>

            <button
              type="button"
              className="b"
              style={{ justifyContent: 'center', padding: '13px', fontSize: '14px' }}
              onClick={() => login(username, password)}
            >
              Sign in
            </button>

            <div className="ln-or">or try the demo</div>

            <div className="ln-demo">
              <button
                type="button"
                className="b s"
                style={{ justifyContent: 'center' }}
                onClick={() => demoLogin('student')}
              >
                Student demo
              </button>
              <button
                type="button"
                className="b s"
                style={{ justifyContent: 'center' }}
                onClick={() => demoLogin('admin')}
              >
                Admin demo
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

