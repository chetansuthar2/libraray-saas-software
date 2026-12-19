import React, { useMemo, useState } from 'react';
import { useLibrary } from '../../context/LibraryContext';
import { inr } from '../../utils/library';
import {
  buildTenantCredentialsText,
  formatDaysLeft,
  getSaasPlan,
  getTenantEffectiveStatus,
  getTenantStatusMeta,
  getTenantUsage,
} from '../../utils/saas';
import { SearchIcon, TrashIcon } from '../common/Icons';

export function SuperAdminLibsView() {
  const {
    saasRegistry,
    saasVersion,
    openSaasModal,
    impersonateTenant,
    toggleTenantStatus,
    deleteTenant,
    showToast,
  } = useLibrary();

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (saasRegistry.tenants || [])
      .map((t) => ({
        tenant: t,
        usage: getTenantUsage(t),
        eff: getTenantEffectiveStatus(t),
      }))
      .filter(({ tenant, eff }) => {
        if (statusFilter !== 'all' && eff !== statusFilter) return false;
        if (!q) return true;
        return `${tenant.name} ${tenant.ownerName} ${tenant.phone} ${tenant.city} ${tenant.adminUsername} ${tenant.studentPrefix}`
          .toLowerCase()
          .includes(q);
      });
  }, [saasRegistry.tenants, saasVersion, query, statusFilter]);

  const copyCreds = async (tenant) => {
    const text = buildTenantCredentialsText(tenant, saasRegistry.platformName);
    try {
      await navigator.clipboard.writeText(text);
      showToast(`Login details copied for ${tenant.name}`);
    } catch {
      openSaasModal({ type: 'tenantCreds', tenantId: tenant.id });
    }
  };

  return (
    <>
      <div className="saas-toolbar">
        <div className="saas-toolbar-left">
          <div className="srch" style={{ flex: '1 1 220px', maxWidth: '300px', minWidth: '180px' }}>
            <SearchIcon />
            <input
              placeholder="Search library, owner, city or username..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="row" style={{ gap: '6px', flexWrap: 'wrap' }}>
            {[
              ['all', 'All'],
              ['active', 'Active'],
              ['expired', 'Expired'],
              ['suspended', 'Blocked'],
            ].map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                className={statusFilter === k ? 'b sm' : 'b s sm'}
                onClick={() => setStatusFilter(k)}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          className="b"
          style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
          onClick={() => openSaasModal({ type: 'addTenant' })}
        >
          + Add New Library
        </button>
      </div>

      <div className="saas-lib-grid">
        {filtered.length > 0 ? (
          filtered.map(({ tenant, usage }) => {
            const plan = getSaasPlan(saasRegistry.saasPlans, tenant.planId);
            const [statusLabel, statusCls] = getTenantStatusMeta(tenant);
            const seatPct = Math.min(
              100,
              Math.round(((usage.seats || 0) / Math.max(1, tenant.maxSeats || 1)) * 100)
            );
            const stuPct = Math.min(
              100,
              Math.round(((usage.students || 0) / Math.max(1, tenant.maxStudents || 1)) * 100)
            );
            const isConfirming = confirmDeleteId === tenant.id;

            return (
              <div key={tenant.id} className="card saas-lib-card">
                <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
                  <div style={{ minWidth: 0 }}>
                    <h3 style={{ margin: 0, fontSize: '17px' }}>{tenant.name}</h3>
                    <small className="mu">
                      {tenant.ownerName}
                      {tenant.city ? ` · ${tenant.city}` : ''}
                      {tenant.phone ? ` · ${tenant.phone}` : ''}
                    </small>
                  </div>
                  <span className={`tag ${statusCls}`}>{statusLabel}</span>
                </div>

                <div className="saas-meta-grid">
                  <div>
                    <small className="mu">Admin Login</small>
                    <code className="saas-code">{tenant.adminUsername}</code>
                  </div>
                  <div>
                    <small className="mu">Student Prefix</small>
                    <code className="saas-code">{tenant.studentPrefix}</code>
                  </div>
                  <div>
                    <small className="mu">SaaS Plan</small>
                    <b>
                      {plan.name} · {inr(tenant.monthlyFee)}/mo
                    </b>
                  </div>
                  <div>
                    <small className="mu">Valid Till</small>
                    <b>
                      {tenant.expiresAt}{' '}
                      <small className="mu">({formatDaysLeft(tenant.expiresAt)})</small>
                    </b>
                  </div>
                </div>

                <div className="saas-bars">
                  <div>
                    <div className="row" style={{ justifyContent: 'space-between', fontSize: '12px' }}>
                      <span className="mu">Students</span>
                      <b>
                        {usage.students} / {tenant.maxStudents}
                      </b>
                    </div>
                    <div className="saas-bar">
                      <i style={{ width: `${stuPct}%` }} />
                    </div>
                  </div>
                  <div>
                    <div className="row" style={{ justifyContent: 'space-between', fontSize: '12px' }}>
                      <span className="mu">Seats Configured</span>
                      <b>
                        {usage.seats} / {tenant.maxSeats}
                      </b>
                    </div>
                    <div className="saas-bar">
                      <i className="bl" style={{ width: `${seatPct}%` }} />
                    </div>
                  </div>
                </div>

                <div className="saas-lib-actions">
                  <button
                    type="button"
                    className="b sm"
                    onClick={() => impersonateTenant(tenant.id)}
                  >
                    Open Panel
                  </button>
                  <button
                    type="button"
                    className="b s sm"
                    onClick={() => openSaasModal({ type: 'renewTenant', tenantId: tenant.id })}
                  >
                    Renew
                  </button>
                  <button
                    type="button"
                    className="b s sm"
                    onClick={() => openSaasModal({ type: 'editTenant', tenantId: tenant.id })}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="b s sm"
                    onClick={() => copyCreds(tenant)}
                  >
                    Copy Login
                  </button>
                  <button
                    type="button"
                    className="b s sm"
                    onClick={() => toggleTenantStatus(tenant.id)}
                  >
                    {tenant.status === 'suspended' ? 'Unblock' : 'Block'}
                  </button>
                  {isConfirming ? (
                    <div className="row" style={{ gap: '6px' }}>
                      <button
                        type="button"
                        className="b sm danger-btn"
                        onClick={() => {
                          deleteTenant(tenant.id);
                          setConfirmDeleteId('');
                        }}
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        className="b s sm"
                        onClick={() => setConfirmDeleteId('')}
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="plan-del-btn"
                      title="Delete library"
                      onClick={() => setConfirmDeleteId(tenant.id)}
                    >
                      <TrashIcon />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        ) : (
          <div className="card empty" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '28px' }}>
            No libraries match this filter.
          </div>
        )}
      </div>
    </>
  );
}
