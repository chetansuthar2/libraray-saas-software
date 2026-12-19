import React, { useMemo } from 'react';
import { useLibrary } from '../../context/LibraryContext';
import { inr, today } from '../../utils/library';
import { getTenantEffectiveStatus } from '../../utils/saas';
import { NavIcon } from '../common/Icons';

export function SuperAdminBillingView() {
  const { saasRegistry } = useLibrary();

  const payments = saasRegistry.saasPayments || [];
  const tenants = saasRegistry.tenants || [];

  const stats = useMemo(() => {
    const curMonth = today().slice(0, 7);
    const totalCollected = payments.reduce((s, p) => s + (Number(p.amt) || 0), 0);
    const thisMonth = payments
      .filter((p) => String(p.date || '').startsWith(curMonth))
      .reduce((s, p) => s + (Number(p.amt) || 0), 0);
    const mrr = tenants
      .filter((t) => getTenantEffectiveStatus(t) === 'active')
      .reduce((s, t) => s + (Number(t.monthlyFee) || 0), 0);
    return { totalCollected, thisMonth, mrr, count: payments.length };
  }, [payments, tenants]);

  return (
    <>
      <div className="att-kpis">
        <div className="stu-stat-card">
          <div className="att-stat-ic gn">
            <NavIcon name="rev" />
          </div>
          <div className="stu-stat-body">
            <span>Total Collected</span>
            <b>{inr(stats.totalCollected)}</b>
            <small className="mu">{stats.count} payments logged</small>
          </div>
        </div>
        <div className="stu-stat-card">
          <div className="att-stat-ic nv">
            <NavIcon name="card" />
          </div>
          <div className="stu-stat-body">
            <span>Collected This Month</span>
            <b>{inr(stats.thisMonth)}</b>
            <small className="mu">{today().slice(0, 7)}</small>
          </div>
        </div>
        <div className="stu-stat-card">
          <div className="att-stat-ic ac">
            <NavIcon name="building" />
          </div>
          <div className="stu-stat-body">
            <span>Projected Monthly (MRR)</span>
            <b>{inr(stats.mrr)}</b>
            <small className="mu">From active libraries</small>
          </div>
        </div>
      </div>

      <div className="card" style={{ marginTop: '16px', padding: '18px 20px' }}>
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: '12px' }}>
          <h2 style={{ margin: 0, fontSize: '16px' }}>SaaS Payment History</h2>
        </div>

        <div className="tw">
          <table className="stu-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Library</th>
                <th>Plan</th>
                <th>Duration</th>
                <th>Mode</th>
                <th style={{ textAlign: 'right' }}>Amount</th>
              </tr>
            </thead>
            <tbody>
              {payments.length > 0 ? (
                payments.map((p) => (
                  <tr key={p.id}>
                    <td>{p.date}</td>
                    <td>
                      <b>{p.tenantName}</b>
                      {p.note && (
                        <small className="mu" style={{ display: 'block' }}>
                          {p.note}
                        </small>
                      )}
                    </td>
                    <td>{p.planName}</td>
                    <td>{p.days}d</td>
                    <td>
                      <span className="tag">{p.mode}</span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <b>{inr(p.amt)}</b>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="empty">
                    No SaaS payments recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
