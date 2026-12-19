import React from 'react';
import { useLibrary } from '../../context/LibraryContext';
import { fmt, getCurrentMonthKey, tm } from '../../utils/library';

const formatRowDate = (isoDate) => {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return {
    day: dt.toLocaleDateString('en-US', { weekday: 'short' }),
    date: dt.toLocaleDateString('en-US', { day: '2-digit', month: 'short' }),
  };
};

const formatMonthTitle = (ym) => {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return ym;
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
};

export function HistoryView() {
  const { state, currentStudent: s } = useLibrary();
  if (!s) return null;

  const curMonth = getCurrentMonthKey();
  const records = state.att
    .filter((x) => x.sid === s.id && fmt(x.in).startsWith(curMonth))
    .sort((a, b) => b.in - a.in);

  const days = new Set(records.map((x) => fmt(x.in))).size;

  return (
    <div className="card hist-shell">
      <div className="hist-head">
        <div>
          <h2>{formatMonthTitle(curMonth)}</h2>
          <div className="att-sub">Monthly attendance log</div>
        </div>

        <div className="hist-summary-pills">
          <span className="hist-stat-pill gn">{days} days present</span>
          <span className="hist-stat-pill">{records.length} visits</span>
        </div>
      </div>

      {records.length > 0 ? (
        <div className="hist-list">
          <div className="hist-list-row hist-list-head">
            <span>Date</span>
            <span>Seat</span>
            <span>Entry</span>
            <span>Exit</span>
          </div>

          {records.map((x, idx) => {
            const { day, date } = formatRowDate(fmt(x.in));
            const isInside = !x.out;
            return (
              <div
                className={`hist-list-row ${isInside ? 'is-live' : ''}`}
                key={`${x.in}-${idx}`}
              >
                <div className="hist-row-date">
                  <span className="hist-row-day">{day}</span>
                  <b>{date}</b>
                </div>

                <div>
                  <span className="hist-seat-badge">{x.seat}</span>
                </div>

                <div className="hist-row-time in">
                  <i />
                  <span>{tm(x.in)}</span>
                </div>

                <div>
                  {isInside ? (
                    <span className="tag gn">Inside now</span>
                  ) : (
                    <div className="hist-row-time out">
                      <i />
                      <span>{tm(x.out)}</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="hist-empty">
          <b>No visits recorded this month yet</b>
          <span>
            Your check-in and check-out entries for {formatMonthTitle(curMonth)} will appear here.
          </span>
        </div>
      )}
    </div>
  );
}

