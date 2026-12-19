import React from 'react';
import { useLibrary } from '../../context/LibraryContext';
import {
  SH,
  diffDays,
  getPlan,
  getShiftFromTimeSlot,
  getStatus,
  isAddonActive,
} from '../../utils/library';
import { Avatar } from '../common/Avatar';
import { NavIcon } from '../common/Icons';
import { RingChart } from '../common/RingChart';

export function StudentProfileView() {
  const { state, currentStudent: s, setView } = useLibrary();
  if (!s) return null;

  const p = getPlan(state.plans, s.plan);
  const sh = SH[getShiftFromTimeSlot(s.timeSlot, p.shift)];
  const d = diffDays(s.end);
  const st = getStatus(s);
  const open = state.att.find((x) => x.sid === s.id && !x.out);
  const allAddons = s.addons || [];
  const totalDays = Math.max(1, p.days || 30);
  const progressPct = Math.max(
    0,
    Math.min(100, Math.round((Math.max(0, d) / totalDays) * 100))
  );

  return (
    <div className="stu-prof-page">
      {/* Digital Membership Pass Card */}
      <div className="card big stu-prof-pass">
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

      {/* Student Details Card */}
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
      </div>

      {/* Active Add-ons Summary */}
      {allAddons.length > 0 && (
        <div className="card home-panel">
          <div className="card-head home-panel-head">
            <div>
              <h2>My Add-on Plans</h2>
              <div className="att-sub">Lockers, cabins &amp; facilities</div>
            </div>
            <span className="count-pill">{allAddons.length} active</span>
          </div>
          <div className="home-extras-list">
            {allAddons.map((a, idx) => {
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
            })}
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
      )}
    </div>
  );
}
