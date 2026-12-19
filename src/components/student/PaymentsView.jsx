import React from 'react';
import { useLibrary } from '../../context/LibraryContext';
import { inr } from '../../utils/library';

const getDateParts = (isoDate) => {
  const [y, m, d] = String(isoDate || '').split('-').map(Number);
  if (!y || !m || !d) {
    return { dayNum: '--', monthShort: '---', fullDate: isoDate || '-' };
  }
  const dt = new Date(y, m - 1, d);
  return {
    dayNum: String(d).padStart(2, '0'),
    monthShort: dt.toLocaleDateString('en-US', { month: 'short' }).toUpperCase(),
    fullDate: dt.toLocaleDateString('en-US', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }),
  };
};

export function PaymentsView() {
  const { state, currentStudent: s } = useLibrary();
  if (!s) return null;

  const records = state.pays.filter((p) => p.sid === s.id).slice().reverse();
  const total = records.reduce((a, p) => a + p.amt, 0);

  return (
    <div className="card pay-shell">
      <div className="pay-head">
        <div className="pay-head-top">
          <h2>Payment History</h2>
          <span className="hist-stat-pill">
            {records.length} {records.length === 1 ? 'transaction' : 'transactions'}
          </span>
        </div>

        <div className="pay-total-box">
          <span>Total Paid</span>
          <b>{inr(total)}</b>
        </div>
      </div>

      {records.length > 0 ? (
        <div className="pay-grid">
          {records.map((p) => {
            const parts = getDateParts(p.date);
            const isUpi = String(p.mode || '').toLowerCase() === 'upi';
            return (
              <div className="pay-card" key={p.id}>
                <div className="pay-card-left">
                  <div className="hist-day-box">
                    <span>{parts.monthShort}</span>
                    <b>{parts.dayNum}</b>
                  </div>
                  <div className="pay-card-info">
                    <b>{p.plan}</b>
                    <small>{parts.fullDate}</small>
                  </div>
                </div>

                <div className="pay-card-right">
                  <b className="pay-amt">{inr(p.amt)}</b>
                  <span className={`pay-mode-pill ${isUpi ? 'upi' : 'cash'}`}>
                    {p.mode} · Paid
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="hist-empty">
          <b>No payments recorded yet</b>
          <span>Your membership and add-on payments will appear here.</span>
        </div>
      )}
    </div>
  );
}

