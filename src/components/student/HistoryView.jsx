import React from 'react';
import { useLibrary } from '../../context/LibraryContext';
import { fmt, tm } from '../../utils/library';

export function HistoryView() {
  const { state, currentStudent: s, histMonth, setHistMonth } = useLibrary();
  if (!s) return null;

  const records = state.att
    .filter((x) => x.sid === s.id && fmt(x.in).startsWith(histMonth))
    .sort((a, b) => b.in - a.in);
  const done = records.filter((x) => x.out);
  const hrs = done.reduce((a, x) => a + (x.out - x.in) / 36e5, 0);
  const days = new Set(records.map((x) => fmt(x.in))).size;

  return (
    <div className="card">
      <div className="fg" style={{ marginBottom: '14px' }}>
        <label>
          Month
          <input
            type="month"
            value={histMonth}
            onChange={(e) => {
              if (e.target.value) setHistMonth(e.target.value);
            }}
          />
        </label>
        <div className="kv" style={{ border: 0 }}>
          <span>Days present</span>
          <b>{days}</b>
        </div>
        <div className="kv" style={{ border: 0 }}>
          <span>Total hours</span>
          <b>{hrs.toFixed(1)}</b>
        </div>
      </div>

      <div className="tw">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Seat</th>
              <th>Entry</th>
              <th>Exit</th>
              <th>Time spent</th>
            </tr>
          </thead>
          <tbody>
            {records.length > 0 ? (
              records.map((x, idx) => (
                <tr key={`${x.in}-${idx}`}>
                  <td>{fmt(x.in)}</td>
                  <td>{x.seat}</td>
                  <td>{tm(x.in)}</td>
                  <td>
                    {x.out ? tm(x.out) : <span className="tag gn">inside</span>}
                  </td>
                  <td>
                    {x.out ? `${((x.out - x.in) / 36e5).toFixed(1)} h` : '-'}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={5}>No visits in this month.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

