import React, { useState } from 'react';
import { useLibrary } from '../../context/LibraryContext';
import {
  SH,
  diffDays,
  fmt,
  getPlan,
  getStatus,
  isAddonActive,
  tm,
  today,
  getShiftFromTimeSlot,
} from '../../utils/library';
import { Avatar } from '../common/Avatar';
import { NavIcon } from '../common/Icons';
import { RingChart } from '../common/RingChart';

export function StudentHomeView() {
  const {
    state,
    currentStudent: s,
    setView,
    markNotificationRead,
    updateStudentPassword,
    showToast,
  } = useLibrary();

  const [pwOpen, setPwOpen] = useState(false);
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');

  if (!s) return null;

  const myReminders = (state.notifications || []).filter(
    (n) => n.recipientRole === 'student' && n.sid === s.id && !n.read
  );

  const p = getPlan(state.plans, s.plan);
  const sh = SH[getShiftFromTimeSlot(s.timeSlot, p.shift)];
  const d = diffDays(s.end);
  const st = getStatus(s);
  const open = state.att.find((x) => x.sid === s.id && !x.out);
  const month = today().slice(0, 7);
  const mine = state.att.filter(
    (x) => x.sid === s.id && fmt(x.in).startsWith(month) && x.out
  );
  const hrs = mine.reduce((a, x) => a + (x.out - x.in) / 36e5, 0);
  const daysPresent = new Set(mine.map((x) => fmt(x.in))).size + (open ? 1 : 0);
  const allAddons = s.addons || [];
  const totalDays = Math.max(1, p.days || 30);
  const progressPct = Math.max(0, Math.min(100, Math.round((Math.max(0, d) / totalDays) * 100)));

  return (
    <>
      {myReminders.length > 0 && (
        <div className="card" style={{ marginBottom: '16px' }}>
          <div className="card-head" style={{ marginBottom: '10px' }}>
            <div>
              <h2 style={{ margin: 0 }}>Plan Reminders ({myReminders.length})</h2>
            </div>
          </div>
          {myReminders.map((r) => (
            <div
              key={r.id}
              className="al am"
              style={{ justifyContent: 'space-between', alignItems: 'center' }}
            >
              <span>
                <b>{r.title}:</b> {r.message}
              </span>
              <button
                type="button"
                className="b s sm"
                onClick={() => markNotificationRead(r.id)}
              >
                Got it
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="hero">
        <div className="card big home-plan-hero">
          <div className="hero-top">
            <div className="hero-copy">
              <div className="hero-greet">
                <span className="hero-greet-dot" />
                Welcome back, {s.name.split(' ')[0]}
              </div>
              <div className="num">{p.name}</div>
              <div className="row" style={{ gap: '8px', marginTop: '6px' }}>
                <span className={`tag ${st[1]}`}>{st[0]}</span>
                {open && <span className="tag gn">Inside · Seat {open.seat}</span>}
              </div>
            </div>
            <RingChart daysLeft={d} totalDays={p.days} />
          </div>

          <div className="hero-prog-wrap">
            <div className="hero-prog-meta">
              <span>Membership cycle</span>
              <b>
                {Math.max(0, d)} of {totalDays} days remaining ({progressPct}%)
              </b>
            </div>
            <div className="hero-prog-track">
              <div className="hero-prog-fill" style={{ width: `${progressPct}%` }} />
            </div>
          </div>

          <div className="hero-specs">
            <div className="hero-spec">
              <div className="lb">Plan ends</div>
              <b>{s.end}</b>
            </div>
            <div className="hero-spec">
              <div className="lb">Seat</div>
              <b>{open ? open.seat : s.seat || 'Any (QR scan)'}</b>
            </div>
            <div className="hero-spec">
              <div className="lb">Time slot</div>
              <b>{s.timeSlot || `${sh.n}, ${sh.s}:00 – ${sh.e}:00`}</b>
            </div>
          </div>
        </div>

        <div className="card stu-profile-card">
          <div className="stu-profile-head">
            <Avatar person={s} large={true} />
            <div className="stu-profile-id">
              <b>{s.name}</b>
              <div className="row" style={{ gap: '6px', marginTop: '4px' }}>
                <span className="stu-id-badge">ID · {s.uid}</span>
                <span className="stu-id-badge muted">Joined {s.start}</span>
              </div>
            </div>
          </div>

          <div className="stu-info-list">
            <div className="kv">
              <span>Plan</span>
              <b className="t" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                {p.name}
                <span className={`tag ${st[1]}`} style={{ padding: '2px 8px', fontSize: '11px' }}>
                  {st[0]}
                </span>
              </b>
            </div>
            <div className="kv">
              <span>Expires on</span>
              <b
                className="t"
                style={
                  d < 0
                    ? { color: 'var(--rd)' }
                    : d <= 7
                    ? { color: 'var(--am)' }
                    : undefined
                }
              >
                {s.end}{' '}
                <small style={{ color: 'var(--mu)', fontWeight: 600 }}>
                  ({d < 0 ? `${Math.abs(d)}d overdue` : `${d}d left`})
                </small>
              </b>
            </div>
            <div className="kv">
              <span>Mobile</span>
              <b className="t">{s.phone}</b>
            </div>
            <div className="kv">
              <span>Email</span>
              <b className="t">{s.email || '-'}</b>
            </div>
            <div className="kv">
              <span>Address</span>
              <b className="t">{s.addr || '-'}</b>
            </div>
            <div className="kv">
              <span>ID proof</span>
              <b className="t">{s.idProof || '-'}</b>
            </div>
          </div>

          <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid var(--bd)' }}>
            {!pwOpen ? (
              <button
                type="button"
                className="b s sm"
                style={{ width: '100%' }}
                onClick={() => {
                  setCurPw('');
                  setNewPw('');
                  setConfirmPw('');
                  setPwOpen(true);
                }}
              >
                Change Password
              </button>
            ) : (
              <form
                style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!curPw) {
                    showToast('Enter your current password');
                    return;
                  }
                  const cleanNew = newPw.trim();
                  if (cleanNew.length < 4) {
                    showToast('New password must be at least 4 characters');
                    return;
                  }
                  if (cleanNew !== confirmPw.trim()) {
                    showToast('New password and confirm password do not match');
                    return;
                  }
                  const ok = await updateStudentPassword(s.id, cleanNew, curPw);
                  if (ok) {
                    setPwOpen(false);
                    setCurPw('');
                    setNewPw('');
                    setConfirmPw('');
                  }
                }}
              >
                <input
                  type="password"
                  placeholder="Current password"
                  value={curPw}
                  onChange={(e) => setCurPw(e.target.value)}
                />
                <input
                  type="password"
                  placeholder="New password (min 4 chars)"
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                />
                <input
                  type="password"
                  placeholder="Confirm new password"
                  value={confirmPw}
                  onChange={(e) => setConfirmPw(e.target.value)}
                />
                <div className="row" style={{ gap: '8px' }}>
                  <button type="submit" className="b sm" style={{ flex: 1 }}>
                    Update Password
                  </button>
                  <button
                    type="button"
                    className="b s sm"
                    onClick={() => setPwOpen(false)}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>

      <div className="cols home-lower-cols">
        <div className="card home-panel">
          <div className="card-head home-panel-head">
            <div style={{ minWidth: 0 }}>
              <h2>Today&apos;s Session</h2>
              <div className="att-sub">Live hall attendance &amp; summary</div>
            </div>
            <span className={`tag ${open ? 'gn' : 'am'}`} style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>
              {open ? 'Checked in' : 'Not checked in'}
            </span>
          </div>

          <div className={`al ${open ? 'gn' : 'am'} home-session-alert`}>
            {open
              ? `Inside since ${tm(open.in)} on seat ${open.seat}`
              : 'Scan a seat QR code to check in.'}
          </div>

          <div className="mini-stat-grid">
            <div className="mini-stat-box">
              <span>Days present</span>
              <b>{daysPresent}</b>
              <small>This month</small>
            </div>
            <div className="mini-stat-box">
              <span>Study hours</span>
              <b>{hrs.toFixed(1)}h</b>
              <small>This month</small>
            </div>
          </div>

          <button
            type="button"
            className="b home-panel-cta"
            onClick={() => setView('scan')}
          >
            <NavIcon name="scan" />
            <span>{open ? 'Check out / Switch seat' : 'Open QR scanner'}</span>
          </button>
        </div>

        <div className="card home-panel">
          <div className="card-head home-panel-head">
            <div style={{ minWidth: 0 }}>
              <h2>My Add-on Plans</h2>
              <div className="att-sub">Lockers, cabins &amp; facilities</div>
            </div>
            <span className="count-pill">{allAddons.length} active</span>
          </div>

          <div className="home-extras-list">
            {allAddons.length > 0 ? (
              allAddons.map((a, idx) => {
                const active = isAddonActive(a);
                return (
                  <div className="extra-item-row" key={idx}>
                    <div className="extra-item-ic">
                      <NavIcon name="plan" />
                    </div>
                    <div className="g">
                      <b>
                        {getPlan(state.plans, a.plan)?.name}
                        {a.unit ? ` #${a.unit}` : ''}
                      </b>
                      <small>
                        {active
                          ? a.oneTime || !a.end
                            ? 'One-time (Active)'
                            : `Valid till ${a.end}`
                          : `Expired on ${a.end}`}
                      </small>
                    </div>
                    <span className={`tag ${active ? 'gn' : 'rd'}`}>
                      {active ? 'Active' : 'Expired'}
                    </span>
                  </div>
                );
              })
            ) : (
              <div className="empty home-addon-empty">No add-on plans yet.</div>
            )}
          </div>

          <button
            type="button"
            className="b s home-panel-cta"
            onClick={() => setView('extra')}
          >
            <NavIcon name="plan" />
            <span>Browse Add Plans</span>
          </button>
        </div>
      </div>
    </>
  );
}

