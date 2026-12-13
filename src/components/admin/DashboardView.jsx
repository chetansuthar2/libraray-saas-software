import React from 'react';
import { useLibrary } from '../../context/LibraryContext';
import {
  isActive,
  diffDays,
  fmt,
  getLast6Months,
  getPlan,
  getStatus,
  inr,
  today,
} from '../../utils/library';
import { Avatar } from '../common/Avatar';
import { AlertIcon, BellIcon, NavIcon } from '../common/Icons';

const formatMonthShort = (ym) => {
  const [y, m] = ym.split('-');
  return new Date(Number(y), Number(m) - 1, 1).toLocaleDateString('en-US', {
    month: 'short',
  });
};

const formatCompactInr = (amt) => {
  if (amt >= 100000) return `₹${(amt / 100000).toFixed(1).replace(/\.0$/, '')}L`;
  if (amt >= 1000) return `₹${(amt / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return `₹${amt}`;
};

function RevenueAreaChart({ data }) {
  const width = 560;
  const height = 190;
  const padX = 36;
  const padTop = 30;
  const padBottom = 30;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;

  const maxVal = Math.max(...data.map((d) => d.amt), 1);
  const stepX = data.length > 1 ? plotW / (data.length - 1) : plotW;

  const points = data.map((d, idx) => {
    const x = padX + idx * stepX;
    const y = padTop + plotH - (d.amt / maxVal) * (plotH - 8);
    return { ...d, x, y, isLast: idx === data.length - 1 };
  });

  // Smooth cubic bezier curve path
  const linePath = points.reduce((acc, pt, idx) => {
    if (idx === 0) return `M ${pt.x} ${pt.y}`;
    const prev = points[idx - 1];
    const cx = (prev.x + pt.x) / 2;
    return `${acc} C ${cx} ${prev.y}, ${cx} ${pt.y}, ${pt.x} ${pt.y}`;
  }, '');

  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x} ${padTop + plotH} L ${points[0].x} ${padTop + plotH} Z`
      : '';

  const gridYs = [0, 0.5, 1].map((r) => padTop + plotH * (1 - r));

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="dash-svg-chart"
      role="img"
      aria-label="6-month revenue trend chart"
    >
      <defs>
        <linearGradient id="dashAreaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#d99b26" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#d99b26" stopOpacity="0.02" />
        </linearGradient>
      </defs>

      {gridYs.map((gy, i) => (
        <line
          key={i}
          x1={padX - 10}
          y1={gy}
          x2={width - padX + 10}
          y2={gy}
          stroke="currentColor"
          strokeOpacity="0.09"
          strokeDasharray="4 4"
        />
      ))}

      {areaPath && <path d={areaPath} fill="url(#dashAreaGrad)" />}
      {linePath && (
        <path
          d={linePath}
          fill="none"
          stroke="#d99b26"
          strokeWidth="3"
          strokeLinecap="round"
        />
      )}

      {points.map((pt) => (
        <g key={pt.month}>
          <circle
            cx={pt.x}
            cy={pt.y}
            r={pt.isLast ? 5.5 : 4}
            fill={pt.isLast ? '#d99b26' : '#ffffff'}
            stroke="#d99b26"
            strokeWidth="2.5"
          />
          <text
            x={pt.x}
            y={pt.y - 12}
            textAnchor="middle"
            className={`dash-svg-val ${pt.isLast ? 'cur' : ''}`}
          >
            {formatCompactInr(pt.amt)}
          </text>
          <text
            x={pt.x}
            y={height - 6}
            textAnchor="middle"
            className={`dash-svg-lbl ${pt.isLast ? 'cur' : ''}`}
          >
            {pt.label}
          </text>
        </g>
      ))}
    </svg>
  );
}

export function DashboardView() {
  const { state, setView, openProfileModal } = useLibrary();

  const todayStr = today();
  const activeStudents = state.students.filter(isActive);
  const expiredCount = state.students.length - activeStudents.length;

  const liveInside = state.att.filter((x) => !x.out);
  const liveOccupiedSeats = new Set(liveInside.map((x) => x.seat).filter(Boolean));
  const emptySeatsNow = Math.max(0, state.seats.length - liveOccupiedSeats.size);
  const occPct = state.seats.length
    ? Math.round((liveOccupiedSeats.size / state.seats.length) * 100)
    : 0;

  const todayEntries = state.att.filter((x) => fmt(x.in) === todayStr).length;
  const todayPasses = (state.walkins || []).filter(
    (w) => w.date === todayStr && w.status === 'seated'
  ).length;
  const openComps = state.comps.filter((c) => c.status === 'Open').length;
  const unreadAdminAlerts = (state.notifications || []).filter(
    (n) => n.recipientRole === 'admin' && !n.read
  ).length;

  const soon = state.students
    .filter((s) => {
      const d = diffDays(s.end);
      return d >= -2 && d <= 2;
    })
    .sort((a, b) => (a.end > b.end ? 1 : -1));

  const mo = getLast6Months();
  const sum = (m) =>
    state.pays
      .filter((p) => p.date.startsWith(m))
      .reduce((a, p) => a + p.amt, 0);

  const chartData = mo.map((m) => ({
    month: m,
    label: formatMonthShort(m),
    amt: sum(m),
  }));

  const cur = chartData[5].amt;
  const prv = chartData[4].amt;
  const pc = prv ? Math.round(((cur - prv) / prv) * 100) : 0;
  const sixMoTotal = chartData.reduce((a, x) => a + x.amt, 0);
  const todayIncome = state.pays
    .filter((p) => p.date === todayStr)
    .reduce((a, p) => a + p.amt, 0);

  return (
    <>
      <div className="dash-kpis">
        <button
          type="button"
          className="dash-kpi-card hero-kpi"
          onClick={() => setView('rev')}
        >
          <div className="dash-kpi-head">
            <span>Income this month</span>
            <span className={`dash-delta ${pc < 0 ? 'dn' : 'up'}`}>
              {pc >= 0 ? '▲' : '▼'} {Math.abs(pc)}%
            </span>
          </div>
          <b>{inr(cur)}</b>
          <small>Today&apos;s collection: {inr(todayIncome)}</small>
        </button>

        <button
          type="button"
          className="dash-kpi-card"
          onClick={() => setView('stu')}
        >
          <div className="dash-kpi-head">
            <span>Active students</span>
            <span className="dash-kpi-dot gn">
              <NavIcon name="stu" />
            </span>
          </div>
          <b>
            {activeStudents.length}{' '}
            <small className="att-cap">/ {state.students.length}</small>
          </b>
          <small>
            {expiredCount} expired · {soon.length} in 2-day window
          </small>
        </button>

        <button
          type="button"
          className="dash-kpi-card"
          onClick={() => setView('walk')}
        >
          <div className="dash-kpi-head">
            <span>Empty seats now</span>
            <span className="dash-kpi-dot nv">
              <NavIcon name="seat" />
            </span>
          </div>
          <b>
            {emptySeatsNow}{' '}
            <small className="att-cap">/ {state.seats.length}</small>
          </b>
          <div className="dash-mini-bar">
            <div style={{ width: `${occPct}%` }} />
          </div>
          <small>{liveInside.length} sitting now · {occPct}% occupied</small>
        </button>

        <button
          type="button"
          className="dash-kpi-card"
          onClick={() => setView('comp')}
        >
          <div className="dash-kpi-head">
            <span>Open complaints</span>
            <span className={`dash-kpi-dot ${openComps > 0 ? 'rd' : 'gn'}`}>
              <NavIcon name="msg" />
            </span>
          </div>
          <b>{openComps}</b>
          <small>{openComps > 0 ? 'Pending admin reply' : 'All issues resolved'}</small>
        </button>
      </div>

      <div className="dash-mid">
        <div className="card">
          <div className="card-head">
            <div>
              <h2>Monthly Revenue</h2>
              <div className="att-sub">
                6-month total: <b>{inr(sixMoTotal)}</b>
              </div>
            </div>
            <button
              type="button"
              className="b s sm"
              onClick={() => setView('rev')}
            >
              Details →
            </button>
          </div>

          <RevenueAreaChart data={chartData} />
        </div>

        <div className="card">
          <div className="card-head">
            <div>
              <h2>Today&apos;s Operations</h2>
              <div className="att-sub">Live hall &amp; daily desk summary</div>
            </div>
          </div>

          <div className="dash-ops-list">
            <button
              type="button"
              className="dash-op-row"
              onClick={() => setView('att')}
            >
              <span className="dash-op-ic gn">
                <NavIcon name="att" />
              </span>
              <div className="dash-op-text">
                <b>QR Check-ins Today</b>
                <small>{liveInside.length} currently inside reading hall</small>
              </div>
              <span className="dash-op-val">{todayEntries}</span>
            </button>

            <button
              type="button"
              className="dash-op-row"
              onClick={() => setView('walk')}
            >
              <span className="dash-op-ic ac">
                <NavIcon name="walk" />
              </span>
              <div className="dash-op-text">
                <b>Active 1-Day Passes</b>
                <small>{emptySeatsNow} empty seats available</small>
              </div>
              <span className="dash-op-val">{todayPasses}</span>
            </button>

            <button
              type="button"
              className="dash-op-row"
              onClick={() => setView('notif')}
            >
              <span className="dash-op-ic nv">
                <BellIcon />
              </span>
              <div className="dash-op-text">
                <b>Unread Expiry Alerts</b>
                <small>1d before, expiry day &amp; 1d after</small>
              </div>
              <span className="dash-op-val">{unreadAdminAlerts}</span>
            </button>

            <button
              type="button"
              className="dash-op-row"
              onClick={() => setView('comp')}
            >
              <span className={`dash-op-ic ${openComps > 0 ? 'rd' : 'gn'}`}>
                <AlertIcon />
              </span>
              <div className="dash-op-text">
                <b>Support Tickets</b>
                <small>{openComps > 0 ? 'Needs response' : 'Inbox clear'}</small>
              </div>
              <span className="dash-op-val">{openComps}</span>
            </button>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <div>
            <h2>Renewals &amp; Expiring Plans</h2>
            <div className="att-sub">
              Showing plans expiring in 2 days, expiring today, and expired up to 2 days ago
            </div>
          </div>
          <span className="count-pill">{soon.length} members</span>
        </div>

        {soon.length > 0 ? (
          <div className="dash-renew-grid">
            {soon.map((s) => {
              const st = getStatus(s);
              const plan = getPlan(state.plans, s.plan) || { name: 'Plan' };
              return (
                <div
                  className={`dash-renew-card ${st[1]}`}
                  key={s.id}
                >
                  <div className="dash-renew-top">
                    <Avatar person={s} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <b>{s.name}</b>
                      <small>
                        {s.uid} · {plan.name}
                      </small>
                    </div>
                    <span className={`tag ${st[1]}`}>{st[0]}</span>
                  </div>
                  <div className="dash-renew-foot">
                    <div>
                      <small className="dash-renew-lbl">Expiry date</small>
                      <b>{s.end}</b>
                    </div>
                    <button
                      type="button"
                      className="b s sm"
                      onClick={() => openProfileModal(s.id)}
                    >
                      Profile →
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="empty">No memberships within the 2-day expiry window.</div>
        )}
      </div>
    </>
  );
}
