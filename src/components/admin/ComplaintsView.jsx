import React, { useState, useEffect } from 'react';
import { useLibrary } from '../../context/LibraryContext';
import { getResolvedCountdown } from '../../utils/library';
import { Avatar } from '../common/Avatar';
import { SearchIcon, SendIcon } from '../common/Icons';

export function ComplaintsView() {
  const { state, replyComplaint } = useLibrary();
  const [query, setQuery] = useState('');

  const ordered = state.comps.slice().reverse();

  const qLower = query.toLowerCase();
  const filtered = ordered.filter((c) => {
    const stu = state.students.find((s) => s.id === c.sid);
    const searchStr = `${stu?.name || ''} ${stu?.uid || ''} ${c.cat} ${c.msg}`.toLowerCase();
    return searchStr.includes(qLower);
  });

  const [activeId, setActiveId] = useState(filtered[0]?.id ?? null);

  useEffect(() => {
    if (!filtered.some((c) => c.id === activeId)) {
      setActiveId(filtered[0]?.id ?? null);
    }
  }, [filtered, activeId]);

  const activeTicket = filtered.find((c) => c.id === activeId) || filtered[0] || null;
  const activeStudent = activeTicket
    ? state.students.find((s) => s.id === activeTicket.sid)
    : null;

  const [replyText, setReplyText] = useState('');

  useEffect(() => {
    setReplyText('');
  }, [activeTicket?.id]);

  const adminMessages = activeTicket
    ? activeTicket.replies ||
      (activeTicket.reply
        ? [{ sender: 'admin', text: activeTicket.reply, time: activeTicket.date }]
        : [])
    : [];

  const handleSend = () => {
    if (!activeTicket) return;
    const ok = replyComplaint(activeTicket.id, replyText, false);
    if (ok) setReplyText('');
  };

  return (
    <>
      <div className="bar2">
        <div className="srch">
          <SearchIcon />
          <input
            placeholder="Search by student, topic or issue"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="card">
          <div className="empty">
            {state.comps.length === 0
              ? 'No complaints yet.'
              : 'No complaints match your search.'}
          </div>
        </div>
      ) : (
        <div className="comp-inbox">
          <div className="comp-sidebar">
            <div className="comp-sidebar-head">
              <span>Tickets</span>
              <span className="count-pill">{filtered.length}</span>
            </div>
            <div className="comp-ticket-list">
              {filtered.map((c) => {
                const stu = state.students.find((s) => s.id === c.sid);
                if (!stu) return null;
                const isSel = activeTicket?.id === c.id;
                const isOpen = c.status === 'Open';
                return (
                  <button
                    key={c.id}
                    type="button"
                    className={`comp-ticket-row ${isSel ? 'on' : ''}`}
                    onClick={() => setActiveId(c.id)}
                  >
                    <Avatar person={stu} />
                    <div className="comp-ticket-info">
                      <div className="comp-ticket-top">
                        <b>{stu.name}</b>
                        <small>{c.date}</small>
                      </div>
                      <div className="comp-ticket-sub">
                        <span className={`comp-dot ${isOpen ? 'am' : 'gn'}`} />
                        <span>{c.cat}</span>
                        <span>·</span>
                        <span className="comp-preview">{c.msg}</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {activeTicket && activeStudent && (
            <div className="comp-detail">
              <div className="comp-detail-head">
                <div className="row" style={{ flexWrap: 'nowrap', gap: '12px' }}>
                  <Avatar person={activeStudent} />
                  <div>
                    <div className="row" style={{ gap: '8px' }}>
                      <b style={{ fontSize: '15.5px' }}>{activeStudent.name}</b>
                      <span className="comp-topic">{activeTicket.cat}</span>
                    </div>
                    <small className="mu">
                      {activeStudent.uid} · {activeStudent.phone} · Ticket #{activeTicket.id}
                    </small>
                  </div>
                </div>

                <div className="row" style={{ gap: '8px' }}>
                  {activeTicket.status === 'Resolved' && (
                    <span className="comp-expire-note">
                      {getResolvedCountdown(activeTicket)}
                    </span>
                  )}
                  <span
                    className={`tag ${activeTicket.status === 'Open' ? 'am' : 'gn'}`}
                  >
                    {activeTicket.status}
                  </span>
                  {activeTicket.status === 'Open' && (
                    <button
                      type="button"
                      className="b s sm"
                      onClick={() => replyComplaint(activeTicket.id, replyText, true)}
                    >
                      Mark resolved
                    </button>
                  )}
                </div>
              </div>

              <div className="comp-thread">
                <div className="comp-bubble-wrap">
                  <div className="comp-bubble-meta">
                    {activeStudent.name} · {activeTicket.date}
                  </div>
                  <div className="comp-bubble">{activeTicket.msg}</div>
                </div>

                {adminMessages.map((m, idx) => (
                  <div className="comp-bubble-wrap me" key={idx}>
                    <div className="comp-bubble-meta">Admin · {m.time}</div>
                    <div className="comp-bubble me">{m.text}</div>
                  </div>
                ))}
              </div>

              <div className="comp-composer">
                <input
                  className="wa-input"
                  placeholder="Type a message..."
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                />
                <button
                  type="button"
                  className="wa-send-btn"
                  title="Send message"
                  onClick={handleSend}
                >
                  <SendIcon />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}
