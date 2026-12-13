import React from 'react';
import { useLibrary } from '../../context/LibraryContext';
import { AT, ST, diffDays } from '../../utils/library';
import { BookIcon, LogoutIcon, NavIcon } from '../common/Icons';

export function Sidebar() {
  const { state, view, setView, logout } = useLibrary();
  const isAdmin = state.sess?.role === 'admin';
  const tabs = isAdmin ? AT : ST;

  const insideCount = state.att.filter((x) => !x.out).length;
  const openComps = state.comps.filter((c) => c.status === 'Open').length;
  const unreadNotifs = (state.notifications || []).filter(
    (n) => n.recipientRole === 'admin' && !n.read
  ).length;
  const enquiryCount =
    state.students.filter((s) => diffDays(s.end) <= 7).length +
    (state.enquiries?.length || 0);

  const getBadge = (key) => {
    if (!isAdmin) return null;
    if (key === 'att' && insideCount > 0) return insideCount;
    if (key === 'comp' && openComps > 0) return openComps;
    if (key === 'enq' && enquiryCount > 0) return enquiryCount;
    if (key === 'notif' && unreadNotifs > 0) return unreadNotifs;
    return null;
  };

  return (
    <aside className="side" id="side">
      <div className="logo">
        <i>
          <BookIcon />
        </i>
        <div>
          Library ERP
          <span className="logo-sub">Study Hall Suite</span>
        </div>
      </div>

      <div className="side-sec">{isAdmin ? 'Management' : 'Student Portal'}</div>

      <div className="side-nav">
        {Object.entries(tabs).map(([key, [label, , icon]]) => {
          const badge = getBadge(key);
          const isActiveTab = key === view || (key === 'stu' && view === 'stu_profile');
          return (
            <button
              key={key}
              type="button"
              className={isActiveTab ? 'on' : ''}
              onClick={() => setView(key)}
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
          onClick={logout}
        >
          <LogoutIcon />
          <span>Log out</span>
        </button>
      </div>
    </aside>
  );
}
