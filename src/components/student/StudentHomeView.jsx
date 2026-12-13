import React from 'react';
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
import { RingChart } from '../common/RingChart';

export function StudentHomeView() {
  const { state, currentStudent: s, setView, markNotificationRead } = useLibrary();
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
        <div className="card big">
          <div
            className="row"
            style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}
          >
            <div>
              <div className="lb">Hello, {s.name.split(' ')[0]}</div>
              <div className="num" style={{ fontSize: '34px' }}>
                {p.name}
              </div>
              <span
                className={`tag ${st[1]}`}
                style={{ display: 'inline-block', marginTop: '4px' }}
              >
                {st[0]}
              </span>
            </div>
            <RingChart daysLeft={d} totalDays={p.days} />
          </div>

          <div className="row" style={{ gap: '26px', marginTop: '16px' }}>
            <div>
              <div className="lb">Plan ends</div>
              <b>{s.end}</b>
            </div>
            <div>
              <div className="lb">Seat</div>
              <b>{open ? open.seat : s.seat || 'Any (QR scan)'}</b>
            </div>
            <div>
              <div className="lb">Time slot</div>
              <b>
                {s.timeSlot || `${sh.n}, ${sh.s}:00 to ${sh.e}:00`}
              </b>
            </div>
          </div>
        </div>

        <div className="card">
          <div
            className="row"
            style={{ flexWrap: 'nowrap', marginBottom: '6px' }}
          >
            <Avatar person={s} large={true} />
            <div>
              <b style={{ fontSize: '17px' }}>{s.name}</b>
              <div style={{ color: 'var(--mu)' }}>Student ID {s.uid}</div>
            </div>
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
          <div className="kv">
            <span>Joined</span>
            <b className="t">{s.start}</b>
          </div>
        </div>
      </div>

      <div className="cols">
        <div className="card">
          <h2>Today</h2>
          <div className={`al ${open ? 'gn' : 'am'}`}>
            {open
              ? `You are inside since ${tm(open.in)} on seat ${open.seat}`
              : 'You are not checked in'}
          </div>
          <div className="kv">
            <span>Days present this month</span>
            <b>{daysPresent}</b>
          </div>
          <div className="kv">
            <span>Hours this month</span>
            <b>{hrs.toFixed(1)}</b>
          </div>
          <button
            type="button"
            className="b"
            style={{ marginTop: '12px' }}
            onClick={() => setView('scan')}
          >
            Open scanner
          </button>
        </div>

        <div className="card">
          <h2>My extras</h2>
          {allAddons.length > 0 ? (
            allAddons.map((a, idx) => {
              const active = isAddonActive(a);
              return (
                <div className="li" key={idx}>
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
            <div className="empty">No extra plans yet.</div>
          )}
          <button
            type="button"
            className="b s"
            style={{ marginTop: '10px' }}
            onClick={() => setView('extra')}
          >
            Get a locker or add-on
          </button>
        </div>
      </div>
    </>
  );
}

