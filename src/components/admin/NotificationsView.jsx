import React, { useMemo, useState } from 'react';
import { useLibrary } from '../../context/LibraryContext';
import { Avatar } from '../common/Avatar';
import { AlertIcon, BellIcon, CheckIcon, SearchIcon } from '../common/Icons';

const PAGE_SIZE = 6;

export function NotificationsView() {
  const {
    state,
    setView,
    markNotificationRead,
    markAllNotificationsRead,
    clearReadNotifications,
    openProfileModal,
  } = useLibrary();

  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);

  // Admin Notifications page only shows Admin expiry alerts (1d before, expiry day, 1d after)
  const adminNotifs = useMemo(
    () => (state.notifications || []).filter((n) => n.recipientRole === 'admin'),
    [state.notifications]
  );

  const unreadCount = adminNotifs.filter((n) => !n.read).length;
  const readCount = adminNotifs.length - unreadCount;

  const qLower = query.trim().toLowerCase();
  const filtered = useMemo(() => {
    return adminNotifs.filter((n) => {
      const matchesFilter =
        filter === 'all' ? true : filter === 'unread' ? !n.read : Boolean(n.read);
      const searchStr = `${n.studentName || ''} ${n.title || ''} ${n.message || ''} ${n.timingLabel || ''}`.toLowerCase();
      const matchesQuery = !qLower || searchStr.includes(qLower);
      return matchesFilter && matchesQuery;
    });
  }, [adminNotifs, filter, qLower]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const pagedNotifs = filtered.slice(startIdx, startIdx + PAGE_SIZE);

  return (
    <>
      <div className="att-kpis">
        <button
          type="button"
          className={`stu-stat-card ${filter === 'all' ? 'on' : ''}`}
          onClick={() => {
            setFilter('all');
            setPage(1);
          }}
        >
          <div className="att-stat-ic nv">
            <BellIcon />
          </div>
          <div className="stu-stat-body">
            <span>Admin alerts</span>
            <b>{adminNotifs.length}</b>
            <small className="mu">1d before, expiry day &amp; 1d after</small>
          </div>
        </button>

        <button
          type="button"
          className={`stu-stat-card ${filter === 'unread' ? 'on' : ''}`}
          onClick={() => {
            setFilter('unread');
            setPage(1);
          }}
        >
          <div className="att-stat-ic ac">
            <AlertIcon />
          </div>
          <div className="stu-stat-body">
            <span>Unread alerts</span>
            <b>{unreadCount}</b>
            <small className="mu">Members needing follow-up</small>
          </div>
        </button>

        <button
          type="button"
          className={`stu-stat-card ${filter === 'read' ? 'on' : ''}`}
          onClick={() => {
            setFilter('read');
            setPage(1);
          }}
        >
          <div className="att-stat-ic gn">
            <CheckIcon />
          </div>
          <div className="stu-stat-body">
            <span>Reviewed</span>
            <b>{readCount}</b>
            <small className="mu">Marked as read</small>
          </div>
        </button>
      </div>

      <div className="bar2 notif-toolbar" style={{ justifyContent: 'space-between' }}>
        <div className="srch notif-srch" style={{ flex: '1 1 240px', maxWidth: '340px' }}>
          <SearchIcon />
          <input
            placeholder="Search student or alert..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
          />
        </div>

        <div className="chips notif-chips">
          {[
            ['all', 'All', adminNotifs.length],
            ['unread', 'Unread', unreadCount],
            ['read', 'Read', readCount],
          ].map(([key, label, cnt]) => (
            <button
              key={key}
              type="button"
              className={`fc ${filter === key ? 'on' : ''}`}
              onClick={() => {
                setFilter(key);
                setPage(1);
              }}
            >
              {label} <b>{cnt}</b>
            </button>
          ))}
        </div>

        <div className="row notif-actions">
          {unreadCount > 0 && (
            <button
              type="button"
              className="b s"
              onClick={() => markAllNotificationsRead('admin')}
            >
              Mark all read
            </button>
          )}
          {readCount > 0 && (
            <button
              type="button"
              className="b s"
              onClick={() => clearReadNotifications('admin')}
            >
              Clear read
            </button>
          )}
          <button type="button" className="b notif-rules-btn" onClick={() => setView('sett')}>
            Manage Rules →
          </button>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <div>
            <h2>Admin Expiry Alerts</h2>
            <div className="att-sub">
              Notifications triggered 1 day before, on expiry day, and 1 day after a student&apos;s plan expires
            </div>
          </div>
          <span className="count-pill">{filtered.length} alerts</span>
        </div>

        {pagedNotifs.length > 0 ? (
          <div className="notif-feed">
            {pagedNotifs.map((n) => {
              const stu = state.students.find((s) => s.id === n.sid) || {
                id: n.sid || 1,
                name: n.studentName || 'Student',
              };
              return (
                <div
                  key={n.id}
                  className={`notif-feed-row role-admin ${
                    n.read ? 'is-read' : 'is-unread'
                  }`}
                >
                  <div className="notif-feed-avatar">
                    <Avatar person={stu} />
                    {!n.read && <span className="notif-feed-dot" />}
                  </div>

                  <div className="notif-feed-main">
                    <div className="notif-feed-meta">
                      <b>{n.studentName}</b>
                      <span className="tag am">{n.timingLabel}</span>
                      <small className="notif-feed-date">{n.date}</small>
                    </div>

                    <div className="notif-feed-title">{n.title}</div>
                    <p className="notif-feed-msg">{n.message}</p>
                  </div>

                  <div className="notif-feed-actions">
                    {!n.read ? (
                      <button
                        type="button"
                        className="b s sm"
                        onClick={() => markNotificationRead(n.id)}
                      >
                        Mark read
                      </button>
                    ) : (
                      <span className="tag">Read</span>
                    )}
                    {n.sid && (
                      <button
                        type="button"
                        className="b s sm"
                        onClick={() => openProfileModal(n.sid)}
                      >
                        Profile →
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="att-empty-box notif-empty-box">
            <div className="notif-empty-ic">
              <BellIcon />
            </div>
            <b>No expiry alerts right now</b>
            <small className="mu">
              Alerts appear automatically when a student&apos;s membership approaches or passes expiry.
            </small>
            <div className="notif-empty-pills">
              <span>1 day before</span>
              <span>On expiry day</span>
              <span>1 day after</span>
            </div>
          </div>
        )}

        {filtered.length > PAGE_SIZE && (
          <div className="pager">
            <span className="pager-info">
              Showing {startIdx + 1}–{Math.min(startIdx + PAGE_SIZE, filtered.length)} of{' '}
              {filtered.length}
            </span>
            <div className="pager-btns">
              <button
                type="button"
                className="b s sm"
                disabled={safePage === 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                ← Prev
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
                <button
                  type="button"
                  key={n}
                  className={`pager-num ${n === safePage ? 'on' : ''}`}
                  onClick={() => setPage(n)}
                >
                  {n}
                </button>
              ))}
              <button
                type="button"
                className="b s sm"
                disabled={safePage === totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next →
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
