import React, { useState } from 'react';
import { useLibrary } from '../../context/LibraryContext';
import { getLast6Months, inr } from '../../utils/library';
import { exportMonthlyRevenueExcel } from '../../utils/exportExcel';
import { DownloadIcon } from '../common/Icons';

const formatMonthShort = (ym) => {
  const [y, m] = ym.split('-');
  return new Date(Number(y), Number(m) - 1, 1).toLocaleDateString('en-US', {
    month: 'short',
  });
};

const formatMonthLong = (ym) => {
  if (!ym || ym === 'all') return 'All Months';
  const [y, m] = ym.split('-');
  return new Date(Number(y), Number(m) - 1, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
};

const formatCompactInr = (amt) => {
  if (amt >= 100000) return `₹${(amt / 100000).toFixed(1).replace(/\.0$/, '')}L`;
  if (amt >= 1000) return `₹${(amt / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return `₹${amt}`;
};

export function RevenueView() {
  const { state, showToast } = useLibrary();
  const mo = getLast6Months();
  const [selectedMonth, setSelectedMonth] = useState(mo[5]);

  const sumForMonth = (m) =>
    state.pays
      .filter((p) => p.date.startsWith(m))
      .reduce((a, p) => a + p.amt, 0);

  const sixMonthTotal = mo.reduce((a, m) => a + sumForMonth(m), 0);
  const maxMonthAmt = Math.max(...mo.map(sumForMonth), 1);

  const isAll = selectedMonth === 'all';
  const activePays = (
    isAll
      ? state.pays
      : state.pays.filter((p) => p.date.startsWith(selectedMonth))
  )
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);

  const activeTotal = activePays.reduce((a, p) => a + p.amt, 0);
  const avgAmt = activePays.length ? Math.round(activeTotal / activePays.length) : 0;

  let deltaPct = null;
  if (!isAll) {
    const [y, m] = selectedMonth.split('-').map(Number);
    const prevDate = new Date(y, m - 2, 1);
    const prevYm = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
    const prevAmt = sumForMonth(prevYm);
    if (prevAmt > 0) {
      deltaPct = Math.round(((activeTotal - prevAmt) / prevAmt) * 100);
    }
  }

  const upiAmt = activePays
    .filter((p) => p.mode === 'UPI')
    .reduce((a, p) => a + p.amt, 0);
  const cashAmt = activePays
    .filter((p) => p.mode === 'Cash')
    .reduce((a, p) => a + p.amt, 0);
  const upiPct = activeTotal ? Math.round((upiAmt / activeTotal) * 100) : 0;
  const cashPct = activeTotal ? 100 - upiPct : 0;

  const groupBy = (key) => {
    const map = {};
    activePays.forEach((p) => {
      const k = p[key] || 'Other';
      if (!map[k]) map[k] = { amt: 0, count: 0 };
      map[k].amt += p.amt;
      map[k].count += 1;
    });
    return Object.entries(map).sort((a, b) => b[1].amt - a[1].amt);
  };

  const handleExportExcel = () => {
    exportMonthlyRevenueExcel({
      monthLabel: isAll ? 'All-Months' : selectedMonth,
      monthPays: activePays,
      allPays: state.pays,
      students: state.students,
      plans: state.plans,
      monthsList: mo,
    });
    showToast(`Exported ${formatMonthLong(selectedMonth)} to Excel (.xlsx)`);
  };

  const renderBreakdownList = (entries, variant = 'ac') => {
    if (entries.length === 0) {
      return <div className="empty">No payments recorded.</div>;
    }
    const base = activeTotal || 1;
    return (
      <div className="rev-bd-list">
        {entries.map(([label, info]) => {
          const pct = Math.round((info.amt / base) * 100);
          const barClass =
            variant === 'mode'
              ? label === 'UPI'
                ? 'is-gn'
                : 'is-ac'
              : 'is-ac';
          return (
            <div className="rev-bd-item" key={label}>
              <div className="rev-bd-top">
                <span className="rev-bd-name">
                  {label}
                  <small>
                    {info.count} {info.count === 1 ? 'txn' : 'txns'} · {pct}%
                  </small>
                </span>
                <b>{inr(info.amt)}</b>
              </div>
              <div className="rev-bd-track">
                <div
                  className={barClass}
                  style={{ width: `${(info.amt / base) * 100}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <>
      <div className="bar2" style={{ justifyContent: 'space-between' }}>
        <div className="row">
          <div className="tool-group" style={{ padding: '4px 10px', height: '40px' }}>
            <span>Month</span>
            <input
              type="month"
              value={isAll ? mo[5] : selectedMonth}
              onChange={(e) => {
                if (e.target.value) setSelectedMonth(e.target.value);
              }}
              style={{
                border: 0,
                background: 'transparent',
                height: '30px',
                padding: '0 4px',
                width: 'auto',
                fontWeight: 600,
              }}
            />
          </div>
          <button
            type="button"
            className={`fc ${isAll ? 'on' : ''}`}
            onClick={() => setSelectedMonth(isAll ? mo[5] : 'all')}
          >
            All months
          </button>
        </div>

        <button type="button" className="b" onClick={handleExportExcel}>
          <DownloadIcon />
          Export {isAll ? 'All' : formatMonthShort(selectedMonth)} Excel (.xlsx)
        </button>
      </div>

      <div className="rev-kpis">
        <div className="rev-kpi hero-kpi">
          <div className="rev-kpi-lbl">
            {isAll ? 'All-time revenue' : formatMonthLong(selectedMonth)}
          </div>
          <div className="rev-kpi-val">{inr(activeTotal)}</div>
          {deltaPct !== null ? (
            <span
              className={`dl-pill ${deltaPct < 0 ? 'n' : ''}`}
              style={{ alignSelf: 'flex-start' }}
            >
              {deltaPct >= 0 ? '▲' : '▼'} {Math.abs(deltaPct)}% vs prev month
            </span>
          ) : (
            <span className="rev-kpi-sub">{activePays.length} payments</span>
          )}
        </div>

        <div className="rev-kpi">
          <div className="rev-kpi-lbl">Last 6 months total</div>
          <div className="rev-kpi-val">{inr(sixMonthTotal)}</div>
          <div className="rev-kpi-sub">Avg {inr(Math.round(sixMonthTotal / 6))} / mo</div>
        </div>

        <div className="rev-kpi">
          <div className="rev-kpi-lbl">Transactions</div>
          <div className="rev-kpi-val">{activePays.length}</div>
          <div className="rev-kpi-sub">Avg {inr(avgAmt)} / receipt</div>
        </div>

        <div className="rev-kpi">
          <div className="rev-kpi-lbl">UPI vs Cash split</div>
          <div className="rev-split-nums">
            <span>
              <i className="dot-gn" />
              UPI <b>{upiPct}%</b>
            </span>
            <span>
              <i className="dot-ac" />
              Cash <b>{cashPct}%</b>
            </span>
          </div>
          <div className="split-bar">
            <div className="split-upi" style={{ width: `${upiPct}%` }} />
            <div className="split-cash" style={{ width: `${cashPct}%` }} />
          </div>
          <div className="rev-kpi-sub">
            {inr(upiAmt)} UPI · {inr(cashAmt)} Cash
          </div>
        </div>
      </div>

      <div className="rev-main-grid">
        <div className="card" style={{ margin: 0, display: 'flex', flexDirection: 'column' }}>
          <div className="card-head">
            <div>
              <h2 style={{ margin: 0 }}>6-Month Revenue Trend</h2>
              <div style={{ color: 'var(--mu)', fontSize: '12px', marginTop: '2px' }}>
                Select a bar to inspect that month
              </div>
            </div>
            <span className="count-pill">{inr(sixMonthTotal)}</span>
          </div>

          <div className="rev-chart-area">
            <div className="rev-gridlines" aria-hidden="true">
              <span />
              <span />
              <span />
              <span />
            </div>
            <div className="rev-chart">
              {mo.map((m) => {
                const amt = sumForMonth(m);
                const hPct = Math.max(6, (amt / maxMonthAmt) * 100);
                const isSel = selectedMonth === m;
                return (
                  <button
                    key={m}
                    type="button"
                    className={`rev-col ${isSel ? 'on' : ''}`}
                    onClick={() => setSelectedMonth(m)}
                    title={`${formatMonthLong(m)}: ${inr(amt)}`}
                  >
                    <div className="rev-col-stage">
                      <span className="rev-col-val">{formatCompactInr(amt)}</span>
                      <div className="rev-col-bar" style={{ height: `${hPct}%` }} />
                    </div>
                    <span className="rev-col-lbl">{formatMonthShort(m)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="card" style={{ margin: 0 }}>
          <div className="card-head">
            <h2>{formatMonthLong(selectedMonth)} Breakdown</h2>
            <span className="count-pill">{inr(activeTotal)}</span>
          </div>

          <div className="rev-bd-section">
            <div className="rev-bd-heading">By Plan</div>
            {renderBreakdownList(groupBy('plan'), 'plan')}
          </div>

          <div className="rev-bd-divider" />

          <div className="rev-bd-section">
            <div className="rev-bd-heading">By Payment Mode</div>
            {renderBreakdownList(groupBy('mode'), 'mode')}
          </div>
        </div>
      </div>
    </>
  );
}
