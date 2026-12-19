import React from 'react';
import { useLibrary } from '../../context/LibraryContext';
import { AT, SAT, ST, diffDays } from '../../utils/library';
import { getTenantEffectiveStatus } from '../../utils/saas';
import { BookIcon, LogoutIcon, NavIcon } from '../common/Icons';

export function Sidebar({ mobileOpen = false, onClose }) {
  const { state, view, setView, logout, saasRegistry, activeTenant } = useLibrary();
  const role = state.sess?.role;
  const isSuperAdmin = role === 'superadmin';
  const isAdmin = role === 'admin';
  const tabs = isSuperAdmin ? SAT : isAdmin ? AT : ST;

  const insideCount = state.att.filter((x) => !x.out).length;
  const openComps = state.comps.filter((c) => c.status === 'Open').length;
  const unreadNotifs = (state.notifications || []).filter(
    (n) => n.recipientRole === 'admin' && !n.read
  ).length;
  const enquiryCount =
    state.students.filter((s) => diffDays(s.end) <= 7).length +
    (state.enquiries?.length || 0);
  const blockedLibs = isSuperAdmin
    ? (saasRegistry.tenants || []).filter((t) => getTenantEffectiveStatus(t) === 'suspended').length
    : 0;
  const renewAttentionLibs = isSuperAdmin
    ? (saasRegistry.tenants || []).filter(
        (t) => t.expiresAt && diffDays(t.expiresAt) <= 15
      ).length
    : 0;

  const getBadge = (key) => {
    if (isSuperAdmin) {
      if (key === 'sa_libs' && blockedLibs > 0) return blockedLibs;
      if (key === 'sa_renew' && renewAttentionLibs > 0) return renewAttentionLibs;
      return null;
    }
    if (!isAdmin) return null;
    if (key === 'att' && insideCount > 0) return insideCount;
    if (key === 'comp' && openComps > 0) return openComps;
    if (key === 'enq' && enquiryCount > 0) return enquiryCount;
    if (key === 'notif' && unreadNotifs > 0) return unreadNotifs;
    return null;
  };

  const brandName = isSuperAdmin
    ? saasRegistry.platformName || 'Library ERP'
    : activeTenant?.name || saasRegistry.platformName || 'Library ERP';
  const brandSub = isSuperAdmin
    ? 'Super Admin Suite'
    : `Powered by ${saasRegistry.platformName || 'Library ERP'}`;

  return (
    <aside className={`side ${mobileOpen ? 'mob-open' : ''}`} id="side">
      <div className="side-head-row">
        <div className="logo" title={brandName}>
          <i aria-hidden="true">
            <BookIcon />
          </i>
          <div className="logo-text">
            <span className="logo-name">{brandName}</span>
            <span className="logo-sub">{brandSub}</span>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            className="mob-close-btn"
            onClick={onClose}
            aria-label="Close menu"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>

      <div className="side-sec">
        {isSuperAdmin ? 'SaaS Control' : isAdmin ? 'Management' : 'Student Portal'}
      </div>

      <div className="side-nav">
        {Object.entries(tabs).map(([key, [label, , icon]]) => {
          const badge = getBadge(key);
          const isActiveTab = key === view || (key === 'stu' && view === 'stu_profile');
          return (
            <button
              key={key}
              type="button"
              className={isActiveTab ? 'on' : ''}
              onClick={() => {
                setView(key);
                if (onClose) onClose();
              }}
            >
              <NavIcon name={icon} />
              <span>{label}</span>
              {badge !== null && <span className="side-badge">{badge}</span>}
            </button>
          );
        })}
      </div>

      <div className="side-foot-wrap">
        <button
          type="button"
          className="side-logout"
          onClick={() => {
            if (onClose) onClose();
            logout();
          }}
        >
          <LogoutIcon />
          <span>Log out</span>
        </button>
      </div>
    </aside>
  );
}
