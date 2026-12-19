import React, { useEffect, useState } from 'react';
import { useLibrary } from '../../context/LibraryContext';
import { getResolvedCountdown } from '../../utils/library';
import { NavIcon, SearchIcon, SendIcon } from '../common/Icons';

const TOPICS = [
  'Seat',
  'Locker',
  'Payment',
  'Noise or behaviour',
  'Facilities',
  'Other',
];

export function HelpView() {
  const { state, currentStudent: s, addComplaint, replyComplaint } = useLibrary();
  const [query, setQuery] = useState('');
  const [composing, setComposing] = useState(false);
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [cat, setCat] = useState('Seat');
  const [msg, setMsg] = useState('');
  const [replyText, setReplyText] = useState('');

  const myComps = s
    ? state.comps.filter((c) => c.sid === s.id).slice().reverse()
    : [];

  const qLower = query.toLowerCase();
  const filtered = myComps.filter((c) => {
    const searchStr = `${c.cat} ${c.msg} ${c.status} #${c.id}`.toLowerCase();
    return searchStr.includes(qLower);
  });

  const [activeId, setActiveId] = useState(filtered[0]?.id ?? null);

  useEffect(() => {
    if (!filtered.some((c) => c.id === activeId)) {
      setActiveId(filtered[0]?.id ?? null);
    }
  }, [filtered, activeId]);

  const activeTicket =
    filtered.find((c) => c.id === activeId) || filtered[0] || null;

  useEffect(() => {
    setReplyText('');
  }, [activeTicket?.id]);

  if (!s) return null;

  const messages = activeTicket
    ? activeTicket.replies ||
      (activeTicket.reply
        ? [{ sender: 'admin', text: activeTicket.reply, time: activeTicket.date }]
        : [])
    : [];

  const handleSubmitNew = () => {
    const nextId = state.cid;
    const ok = addComplaint(cat, msg);
    if (ok) {
      setMsg('');
      setComposing(false);
      setActiveId(nextId);
      setMobileChatOpen(true);
    }
  };

  const handleSendReply = () => {
    if (!activeTicket) return;
    const ok = replyComplaint(activeTicket.id, replyText, false, 'student');
    if (ok) setReplyText('');
  };

  const showNewForm = composing || myComps.length === 0;
  const isDetailOpenOnMobile = mobileChatOpen || composing;

  return (
    <>
      <div className="bar2 help-toolbar">
        <div className="srch help-srch">
          <SearchIcon />
          <input
            placeholder="Search complaints by topic or issue"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <button
          type="button"
          className="b help-new-btn"
          onClick={() => {
            setComposing(true);
            setMobileChatOpen(true);
          }}
        >
          + Raise complaint
        </button>
      </div>

      <div className={`comp-inbox help-inbox ${isDetailOpenOnMobile ? 'chat-open' : 'list-open'}`}>
        <div className="comp-sidebar">
          <div className="comp-sidebar-head">
            <span>My Complaints</span>
            <span className="count-pill">{filtered.length}</span>
          </div>
          <div className="comp-ticket-list">
            {filtered.length > 0 ? (
              filtered.map((c) => {
                const isSel = !showNewForm && activeTicket?.id === c.id;
                const isOpen = c.status === 'Open';
                return (
                  <button
                    key={c.id}
                    type="button"
                    className={`comp-ticket-row ${isSel ? 'on' : ''}`}
                    onClick={() => {
                      setComposing(false);
                      setActiveId(c.id);
                      setMobileChatOpen(true);
                    }}
                  >
                    <span className={`comp-ticket-badge ${isOpen ? 'am' : 'gn'}`}>
                      #{c.id}
                    </span>
                    <div className="comp-ticket-info">
                      <div className="comp-ticket-top">
                        <b>{c.cat}</b>
                        <small>{c.date}</small>
                      </div>
                      <div className="comp-ticket-sub">
                        <span className={`comp-dot ${isOpen ? 'am' : 'gn'}`} />
                        <span>{c.status}</span>
                        <span>·</span>
                        <span className="comp-preview">{c.msg}</span>
                      </div>
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="att-empty-box help-empty-box">
                <div className="notif-empty-ic">
                  <NavIcon name="msg" />
                </div>
                <b>{myComps.length === 0 ? 'No complaints yet' : 'No matching complaints'}</b>
                <small className="mu">
                  {myComps.length === 0
                    ? 'Tap "+ Raise complaint" above to message the Library Admin.'
                    : 'Try searching with a different keyword.'}
                </small>
              </div>
            )}
          </div>
        </div>

        {showNewForm ? (
          <div className="comp-detail">
            <div className="comp-detail-head">
              <div className="row" style={{ flexWrap: 'nowrap', gap: '10px', minWidth: 0 }}>
                <button
                  type="button"
                  className="comp-back-btn"
                  aria-label="Back to complaints"
                  onClick={() => {
                    setComposing(false);
                    setMobileChatOpen(false);
                  }}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M15 18l-6-6 6-6" />
                  </svg>
                </button>
                <span className="comp-admin-ic">
                  <NavIcon name="msg" />
                </span>
                <div style={{ minWidth: 0 }}>
                  <b style={{ fontSize: '15.5px', display: 'block' }}>
                    Raise a complaint
                  </b>
                  <small className="mu">
                    Send your issue directly to the Library Admin
                  </small>
                </div>
              </div>
              {myComps.length > 0 && (
                <button
                  type="button"
                  className="b s sm help-cancel-desk"
                  onClick={() => {
                    setComposing(false);
                    setMobileChatOpen(false);
                  }}
                >
                  Cancel
                </button>
              )}
            </div>

            <div className="comp-new-form">
              <label>
                Topic
                <select
                  id="ccat"
                  value={cat}
                  onChange={(e) => setCat(e.target.value)}
                >
                  {TOPICS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Describe your issue
                <textarea
                  id="cmsg"
                  placeholder="Write your issue in detail..."
                  value={msg}
                  onChange={(e) => setMsg(e.target.value)}
                />
              </label>

              <div className="help-submit-row">
                <button type="button" className="b help-submit-btn" onClick={handleSubmitNew}>
                  Submit complaint
                </button>
              </div>
            </div>
          </div>
        ) : activeTicket ? (
          <div className="comp-detail">
            <div className="comp-detail-head">
              <div className="row" style={{ flexWrap: 'nowrap', gap: '10px', minWidth: 0 }}>
                <button
                  type="button"
                  className="comp-back-btn"
                  aria-label="Back to complaints"
                  onClick={() => setMobileChatOpen(false)}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M15 18l-6-6 6-6" />
                  </svg>
                </button>
                <span className="comp-admin-ic">
                  <NavIcon name="msg" />
                </span>
                <div style={{ minWidth: 0 }}>
                  <div className="row" style={{ gap: '8px' }}>
                    <b style={{ fontSize: '15.5px' }}>{activeTicket.cat}</b>
                    <span className="comp-topic">Ticket #{activeTicket.id}</span>
                  </div>
                  <small className="mu">
                    Library Admin Support · Raised {activeTicket.date}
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
              </div>
            </div>

            <div className="comp-thread">
              <div className="comp-bubble-wrap me">
                <div className="comp-bubble-meta">
                  You · {activeTicket.date}
                </div>
                <div className="comp-bubble me">{activeTicket.msg}</div>
              </div>

              {messages.map((m, idx) => {
                const isMe = m.sender === 'student';
                return (
                  <div
                    className={`comp-bubble-wrap ${isMe ? 'me' : ''}`}
                    key={idx}
                  >
                    <div className="comp-bubble-meta">
                      {isMe ? 'You' : 'Admin'} · {m.time}
                    </div>
                    <div className={`comp-bubble ${isMe ? 'me' : ''}`}>
                      {m.text}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="comp-composer">
              <input
                className="wa-input"
                placeholder="Type a message to admin..."
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSendReply();
                  }
                }}
              />
              <button
                type="button"
                className="wa-send-btn"
                title="Send message"
                onClick={handleSendReply}
              >
                <SendIcon />
              </button>
            </div>
          </div>
        ) : (
          <div className="comp-detail">
            <div className="empty" style={{ padding: '28px' }}>
              Select a complaint from the left or click &quot;+ Raise complaint&quot;.
            </div>
          </div>
        )}
      </div>
    </>
  );
}

