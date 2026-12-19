import React, { useMemo, useState } from 'react';
import { useLibrary } from '../../context/LibraryContext';
import { diffDays, inr } from '../../utils/library';
import { formatDaysLeft, getSaasPlan } from '../../utils/saas';
import { PhoneIcon, SearchIcon } from '../common/Icons';

const SOON_DAYS = 15;

export function SuperAdminRenewalsView() {
  const {
    saasRegistry,
    saasVersion,
    openSaasModal,
    toggleTenantStatus,
  } = useLibrary();

  const [filter, setFilter] = useState('attention'); // 'attention' | 'expired' | 'soon' | 'all'
  const [query, setQuery] = useState('');

  const { rows, counts } = useMemo(() => {
    const tenants = saasRegistry.tenants || [];
    let expired = 0;
    let soon = 0;

    const list = tenants
      .map((t) => {
        const d = t.expiresAt ? diffDays(t.expiresAt) : 9999;
        if (d < 0) expired++;
        else if (d <= SOON_DAYS) soon++;
        return { tenant: t, daysLeft: d };
      })
      .sort((a, b) => a.daysLeft - b.daysLeft);

    return {
      rows: list,
      counts: {
        attention: expired + soon,
        expired,
        soon,
        all: tenants.length,
      },
    };
  }, [saasRegistry.tenants, saasVersion]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter(({ tenant, daysLeft }) => {
      if (filter === 'attention' && daysLeft > SOON_DAYS) return false;
      if (filter === 'expired' && daysLeft >= 0) return false;
      if (filter === 'soon' && (daysLeft < 0 || daysLeft > SOON_DAYS)) return false;
      if (!q) return true;
      return `${tenant.name} ${tenant.ownerName} ${tenant.phone} ${tenant.city}`
        .toLowerCase()
        .includes(q);
    });
  }, [rows, filter, query]);

  return (
    <>
      <div className="saas-toolbar">
        <div className="saas-bill-tabs" role="tablist" aria-label="Renewal filters">
          {[
            ['attention', 'Due & Expiring', counts.attention],
            ['expired', 'Expired', counts.expired],
            ['soon', `Expiring (≤${SOON_DAYS}d)`, counts.soon],
            ['all', 'All Libraries', counts.all],
          ].map(([key, label, cnt]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={filter === key}
              className={filter === key ? 'on' : ''}
              onClick={() => setFilter(key)}
            >
              <span>{label}</span>
              <span className="saas-tab-cnt">{cnt}</span>
            </button>
          ))}
        </div>

        <div className="srch saas-renew-search" style={{ flex: '0 1 260px', minWidth: '200px' }}>
          <SearchIcon />
          <input
            placeholder="Search library or owner..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      <div className="card" style={{ padding: '18px 20px' }}>
        <div className="tw">
          <table className="stu-table">
            <thead>
              <tr>
                <th>Library</th>
                <th>Owner / Contact</th>
                <th>Plan &amp; Fee</th>
                <th>Valid Till</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length > 0 ? (
                filtered.map(({ tenant, daysLeft }) => {
                  const plan = getSaasPlan(saasRegistry.saasPlans, tenant.planId);
                  const isExpired = daysLeft < 0;
                  const isSoon = daysLeft >= 0 && daysLeft <= SOON_DAYS;
                  const badgeCls = isExpired ? 'rd' : isSoon ? 'am' : 'gn';
                  const waText = `Hi ${tenant.ownerName}, your ${saasRegistry.platformName} subscription for ${tenant.name} (${plan.name}, ${inr(tenant.monthlyFee)}/mo) ${
                    isExpired
                      ? `expired on ${tenant.expiresAt}`
                      : `will expire on ${tenant.expiresAt} (${formatDaysLeft(tenant.expiresAt)})`
                  }. Please renew to keep admin access active.`;

                  return (
                    <tr key={tenant.id}>
                      <td>
                        <b>{tenant.name}</b>
                        <small className="mu" style={{ display: 'block' }}>
                          {tenant.city || '—'}
                        </small>
                      </td>
                      <td>
                        {tenant.ownerName}
                        <small className="mu" style={{ display: 'block' }}>
                          {tenant.phone || 'No mobile'}
                        </small>
                      </td>
                      <td>
                        <b>{plan.name}</b>
                        <small className="mu" style={{ display: 'block' }}>
                          {inr(tenant.monthlyFee)}/mo
                        </small>
                      </td>
                      <td>
                        <b>{tenant.expiresAt}</b>
                      </td>
                      <td>
                        <span className={`tag ${badgeCls}`}>
                          {formatDaysLeft(tenant.expiresAt)}
                        </span>
                      </td>
                      <td>
                        <div className="row" style={{ justifyContent: 'flex-end', gap: '8px', flexWrap: 'nowrap' }}>
                          <button
                            type="button"
                            className="b sm"
                            onClick={() =>
                              openSaasModal({ type: 'renewTenant', tenantId: tenant.id })
                            }
                          >
                            Renew
                          </button>
                          {tenant.phone && (
                            <>
                              <a
                                className="b s sm"
                                href={`tel:${tenant.phone}`}
                                title={`Call ${tenant.phone}`}
                              >
                                <PhoneIcon />
                              </a>
                              <a
                                className="b s sm"
                                target="_blank"
                                rel="noreferrer"
                                href={`https://wa.me/91${tenant.phone}?text=${encodeURIComponent(
                                  waText
                                )}`}
                              >
                                WhatsApp
                              </a>
                            </>
                          )}
                          <button
                            type="button"
                            className="b s sm"
                            onClick={() => toggleTenantStatus(tenant.id)}
                          >
                            {tenant.status === 'suspended' ? 'Unblock' : 'Block'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} className="empty" style={{ textAlign: 'center', padding: '28px' }}>
                    {filter === 'attention'
                      ? `All libraries are safe — none expired or expiring within ${SOON_DAYS} days.`
                      : 'No libraries found in this filter.'}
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
