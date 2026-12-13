import React, { useEffect, useRef, useState } from 'react';
import { useLibrary } from '../../context/LibraryContext';
import { AT, ST } from '../../utils/library';
import { Avatar } from '../common/Avatar';
import { BellIcon, MoonIcon, NavIcon, SunIcon } from '../common/Icons';

export function TopBar() {
  const {
    state,
    view,
    setView,
    theme,
    toggleTheme,
    currentStudent,
    markNotificationRead,
    markAllNotificationsRead,
    clearReadNotifications,
    openProfileModal,
  } = useLibrary();

  const [notifOpen, setNotifOpen] = useState(false);
  const notifWrapRef = useRef(null);

  const isAdmin = state.sess?.role === 'admin';
  const tabs = isAdmin ? AT : ST;
  const activeTab =
    view === 'stu_profile'
      ? ['Student Profile', 'Plan, extra facilities, login & payment history', 'stu']
      : tabs[view] || Object.values(tabs)[0];
  const user = isAdmin ? { id: 3, name: 'Admin' } : currentStudent;

  const myNotifs = (state.notifications || []).filter((n) =>
    isAdmin
      ? n.recipientRole === 'admin'
      : n.recipientRole === 'student' && n.sid === currentStudent?.id
  );
  const unreadCount = myNotifs.filter((n) => !n.read).length;

  useEffect(() => {
    const handleOutside = (e) => {
      if (notifWrapRef.current && !notifWrapRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const dateStr = new Date().toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

  return (
    <header className="top top-card">
      <div className="top-left">
        <div className="top-icon">
          <NavIcon name={activeTab[2] || 'dash'} />
        </div>
        <div>
          <div className="row" style={{ gap: '10px', alignItems: 'center' }}>
            <h1 id="ttl">{activeTab[0]}</h1>
            <span className="top-date-pill">{dateStr}</span>
          </div>
          <div className="sub" id="sb">
            {activeTab[1]}
          </div>
        </div>
      </div>

      <div className="tools" id="tools">
        <div className="top-cluster">
          <div className="notif-wrap" ref={notifWrapRef}>
            <button
              type="button"
              className={`top-ctrl-btn ${notifOpen ? 'on' : ''}`}
              onClick={() => setNotifOpen((o) => !o)}
              title="Notifications"
              aria-label="Notifications"
            >
              <BellIcon />
              {unreadCount > 0 && (
                <span className="notif-badge">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="notif-pop">
                <div className="notif-pop-head">
                  <div>
                    <b>Notifications</b>
                    <span>{unreadCount} unread</span>
                  </div>
                  <div className="row" style={{ gap: '6px' }}>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        className="b s sm"
                        onClick={() =>
                          markAllNotificationsRead(
                            isAdmin ? 'admin' : 'student',
                            currentStudent?.id
                          )
                        }
                      >
                        Mark all read
                      </button>
                    )}
                    {myNotifs.some((n) => n.read) && (
                      <button
                        type="button"
                        className="b s sm"
                        onClick={() =>
                          clearReadNotifications(
                            isAdmin ? 'admin' : 'student',
                            currentStudent?.id
                          )
                        }
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                <div className="notif-list">
                  {myNotifs.length > 0 ? (
                    myNotifs.slice(0, 20).map((n) => (
                      <div
                        key={n.id}
                        className={`notif-item ${n.read ? '' : 'unread'}`}
                        onClick={() => {
                          markNotificationRead(n.id);
                          if (isAdmin && n.sid) {
                            openProfileModal(n.sid);
                            setNotifOpen(false);
                          }
                        }}
                      >
                        <div className="notif-item-top">
                          <b>{n.title}</b>
                          <small>{n.date}</small>
                        </div>
                        <p>{n.message}</p>
                        <span className="stu-slot-pill" style={{ marginTop: '6px' }}>
                          {n.timingLabel}
                        </span>
                      </div>
                    ))
                  ) : (
                    <div
                      className="empty"
                      style={{ padding: '18px 14px', textAlign: 'center' }}
                    >
                      No notifications yet.
                    </div>
                  )}
                </div>

                {isAdmin && (
                  <div className="notif-pop-foot">
                    <button
                      type="button"
                      className="b s sm"
                      style={{ width: '100%' }}
                      onClick={() => {
                        setView('notif');
                        setNotifOpen(false);
                      }}
                    >
                      Open Notifications page →
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            className={`top-theme-btn ${theme === 'dark' ? 'is-dark' : 'is-light'}`}
            onClick={toggleTheme}
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          >
            {theme === 'dark' ? <MoonIcon /> : <SunIcon />}
          </button>

          <span className="top-div" />

          {user && (
            <div className="top-user">
              <Avatar person={user} />
              <div className="user-pill-text">
                <b>{user.name}</b>
                <small>{isAdmin ? 'Administrator' : user.uid}</small>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
