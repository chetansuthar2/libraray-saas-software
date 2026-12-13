import React, { useState } from 'react';
import { useLibrary } from '../../context/LibraryContext';
import { getResolvedCountdown } from '../../utils/library';

const TOPICS = [
  'Seat',
  'Locker',
  'Payment',
  'Noise or behaviour',
  'Facilities',
  'Other',
];

export function HelpView() {
  const { state, currentStudent: s, addComplaint } = useLibrary();
  const [cat, setCat] = useState('Seat');
  const [msg, setMsg] = useState('');

  if (!s) return null;

  const list = state.comps.filter((c) => c.sid === s.id).slice().reverse();

  const handleSubmit = () => {
    const ok = addComplaint(cat, msg);
    if (ok) setMsg('');
  };

  return (
    <>
      <div className="card">
        <h2>Raise a complaint</h2>
        <div className="fg">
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
        </div>
        <label style={{ margin: '12px 0' }}>
          Describe the issue
          <textarea
            id="cmsg"
            value={msg}
            onChange={(e) => setMsg(e.target.value)}
          />
        </label>
        <button type="button" className="b" onClick={handleSubmit}>
          Submit complaint
        </button>
      </div>

      <div className="card">
        <h2>My complaints ({list.length})</h2>
        {list.length > 0 ? (
          list.map((c) => (
            <div
              className="li"
              style={{ alignItems: 'flex-start' }}
              key={c.id}
            >
              <div className="g">
                <b>{c.cat}</b>{' '}
                <span className={`tag ${c.status === 'Open' ? 'am' : 'gn'}`}>
                  {c.status}
                </span>{' '}
                {c.status === 'Resolved' && (
                  <span className="comp-expire-note" style={{ marginRight: '6px' }}>
                    {getResolvedCountdown(c)}
                  </span>
                )}
                <small>{c.date}</small>
                <p style={{ margin: '6px 0' }}>{c.msg}</p>
                {c.replies?.length > 0
                  ? c.replies.map((r, idx) => (
                      <div className="al gn" key={idx}>
                        Admin ({r.time}): {r.text}
                      </div>
                    ))
                  : c.reply && <div className="al gn">Admin: {c.reply}</div>}
              </div>
            </div>
          ))
        ) : (
          <div className="empty">You have not raised any complaints.</div>
        )}
      </div>
    </>
  );
}

