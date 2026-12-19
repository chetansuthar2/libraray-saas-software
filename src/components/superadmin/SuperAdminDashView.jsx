import React, { useMemo } from 'react';
import { useLibrary } from '../../context/LibraryContext';
import { inr, today } from '../../utils/library';
import {
  getTenantEffectiveStatus,
  getTenantUsage,
} from '../../utils/saas';
import { NavIcon } from '../common/Icons';

const PLAN_COLORS = ['#6366f1', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899'];

function buildLast6Months() {
  const res = [];
  const d = new Date();
  d.setDate(1);
  for (let i = 5; i >= 0; i--) {
    const dt = new Date(d.getFullYear(), d.getMonth() - i, 1);
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    const label = dt.toLocaleString('en-IN', { month: 'short' });
    res.push({ key, label });
  }
  return res;
}

function compactInr(n) {
  const num = Number(n) || 0;
  if (num >= 100000) return `₹${(num / 100000).toFixed(1)}L`;
  if (num >= 1000) return `₹${(num / 1000).toFixed(num % 1000 === 0 ? 0 : 1)}k`;
  return `₹${num}`;
}

function RevenueTrendChart({ data }) {
  const width = 560;
  const height = 210;
  const padX = 36;
  const padTop = 28;
  const padBottom = 34;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;
  const maxVal = Math.max(1000, ...data.map((d) => d.amt));

  const points = data.map((d, idx) => ({
    ...d,
    x: data.length === 1 ? width / 2 : padX + (plotW * idx) / (data.length - 1),
    y: padTop + plotH * (1 - d.amt / maxVal),
    isLast: idx === data.length - 1,
  }));

  const linePath = points
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`)
    .join(' ');
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x} ${padTop + plotH} L ${points[0].x} ${padTop + plotH} Z`
      : '';

  const gridYs = [0, 0.5, 1].map((r) => padTop + plotH * (1 - r));

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="sao-svg-chart"
      role="img"
      aria-label="6-month SaaS revenue trend"
    >
      <defs>
        <linearGradient id="saoAreaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#818cf8" stopOpacity="0.38" />
          <stop offset="100%" stopColor="#818cf8" stopOpacity="0.02" />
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
          strokeOpacity="0.1"
          strokeDasharray="4 4"
        />
      ))}

      {areaPath && <path d={areaPath} fill="url(#saoAreaGrad)" />}
      {linePath && (
        <path
          d={linePath}
          fill="none"
          stroke="#818cf8"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}

      {points.map((pt) => (
        <g key={pt.key}>
          <circle
            cx={pt.x}
            cy={pt.y}
            r={pt.isLast ? 5.5 : 4}
            fill={pt.isLast ? '#6366f1' : '#0f1625'}
            stroke="#a5b4fc"
            strokeWidth="2.5"
          />
          <text
            x={pt.x}
            y={pt.y - 12}
            textAnchor="middle"
            className={`sao-chart-val ${pt.isLast ? 'cur' : ''}`}
          >
            {compactInr(pt.amt)}
          </text>
          <text
            x={pt.x}
            y={height - 10}
            textAnchor="middle"
            className="sao-chart-lbl"
          >
            {pt.label}
          </text>
        </g>
      ))}
    </svg>
  );
}

export function SuperAdminDashView() {
  const { saasRegistry, saasVersion, setView, openSaasModal } = useLibrary();

  const metrics = useMemo(() => {
    const tenants = saasRegistry.tenants || [];
    const plans = saasRegistry.saasPlans || [];
    const payments = saasRegistry.saasPayments || [];

    let activeCount = 0;
    let blockedCount = 0;
    let expiredCount = 0;
    let mrr = 0;
    let totalStudents = 0;
    let totalSeats = 0;
    let insideNow = 0;

    tenants.forEach((t) => {
      const usage = getTenantUsage(t);
      const eff = getTenantEffectiveStatus(t);
      if (eff === 'active') {
        activeCount++;
        mrr += Number(t.monthlyFee) || 0;
      } else if (eff === 'expired') {
        expiredCount++;
      } else {
        blockedCount++;
      }
      totalStudents += usage.students;
      totalSeats += usage.seats;
      insideNow += usage.insideNow;
    });

    const totalCollected = payments.reduce((s, p) => s + (Number(p.amt) || 0), 0);
    const curMonthKey = today().slice(0, 7);
    const thisMonthCollected = payments
      .filter((p) => String(p.date || '').startsWith(curMonthKey))
      .reduce((s, p) => s + (Number(p.amt) || 0), 0);

    const trend = buildLast6Months().map((m) => ({
      ...m,
      amt: payments
        .filter((p) => String(p.date || '').startsWith(m.key))
        .reduce((s, p) => s + (Number(p.amt) || 0), 0),
    }));

    const planBreakdown = plans.map((p, idx) => {
      const list = tenants.filter((t) => t.planId === p.id);
      const rev = list
        .filter((t) => getTenantEffectiveStatus(t) === 'active')
        .reduce((s, t) => s + (Number(t.monthlyFee) || 0), 0);
      return {
        id: p.id,
        name: p.name,
        count: list.length,
        pct: tenants.length ? Math.round((list.length / tenants.length) * 100) : 0,
        rev,
        color: PLAN_COLORS[idx % PLAN_COLORS.length],
      };
    });

    return {
      totalLibraries: tenants.length,
      activeCount,
      blockedCount,
      expiredCount,
      mrr,
      totalCollected,
      thisMonthCollected,
      totalStudents,
      totalSeats,
      insideNow,
      trend,
      planBreakdown,
    };
  }, [saasRegistry, saasVersion]);

  return (
    <div className="sao-wrap">
      {/* Executive Hero Banner */}
      <div className="sao-hero">
        <div className="sao-hero-left">
          <div className="sao-live-pill">
            <i />
            <span>Live SaaS Console</span>
          </div>
          <h2>
            {metrics.activeCount} {metrics.activeCount === 1 ? 'Library' : 'Libraries'} Active on{' '}
            <span>{saasRegistry.platformName}</span>
          </h2>
          <p>
            {metrics.blockedCount} blocked · {metrics.expiredCount} expired · {metrics.insideNow} students studying live right now.
          </p>
          <div className="sao-hero-btns">
            <button
              type="button"
              className="sao-btn-primary"
              onClick={() => openSaasModal({ type: 'addTenant' })}
            >
              + Add New Library
            </button>
            <button
              type="button"
              className="sao-btn-ghost"
              onClick={() => setView('sa_libs')}
            >
              Manage Libraries →
            </button>
          </div>
        </div>

        <div className="sao-hero-metrics">
          <div className="sao-metric">
            <span className="sao-metric-ic pu">
              <NavIcon name="rev" />
            </span>
            <div>
              <small>Monthly (MRR)</small>
              <b>{inr(metrics.mrr)}</b>
            </div>
          </div>
          <div className="sao-metric">
            <span className="sao-metric-ic gn">
              <NavIcon name="card" />
            </span>
            <div>
              <small>This Month</small>
              <b>{inr(metrics.thisMonthCollected)}</b>
            </div>
          </div>
        </div>
      </div>

      {/* Analytics Row: Revenue Trend Chart + Plan Breakdown */}
      <div className="sao-dash-grid">
        <div className="card sao-panel">
          <div className="sao-panel-head">
            <div>
              <h3>SaaS Revenue Trend</h3>
              <small className="mu">Last 6 months subscription collections</small>
            </div>
            <span className="sao-total-chip">Total {inr(metrics.totalCollected)}</span>
          </div>
          <RevenueTrendChart data={metrics.trend} />
        </div>

        <div className="card sao-panel">
          <div className="sao-panel-head">
            <div>
              <h3>Libraries by Plan</h3>
              <small className="mu">{metrics.totalLibraries} total subscribed</small>
            </div>
            <button type="button" className="b s sm" onClick={() => setView('sa_plans')}>
              Plans →
            </button>
          </div>

          <div className="sao-plan-list">
            {metrics.planBreakdown.map((p) => (
              <div key={p.id} className="sao-plan-item">
                <div className="sao-plan-top">
                  <div className="row" style={{ gap: '8px' }}>
                    <i className="sao-dot" style={{ background: p.color }} />
                    <b>{p.name}</b>
                  </div>
                  <span>
                    <b>{p.count}</b> {p.count === 1 ? 'lib' : 'libs'} · {inr(p.rev)}/mo
                  </span>
                </div>
                <div className="sao-bar">
                  <i style={{ width: `${p.pct}%`, background: p.color }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
