import React, { useMemo, useState } from 'react';
import { useLibrary } from '../../context/LibraryContext';
import { fmt, getPlan, getShiftFromTimeSlot, tm, today } from '../../utils/library';
import { Avatar } from '../common/Avatar';
import { NavIcon, SearchIcon } from '../common/Icons';

const PAGE_SIZE = 8;

export function AttendanceView() {
  const { state, adminCheckInOut } = useLibrary();
  const [query, setQuery] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [page, setPage] = useState(1);

  const ins = state.att.filter((x) => !x.out);
  const todayStr = today();
  const todayEntries = state.att.filter((x) => fmt(x.in) === todayStr).length;
  const totalSeats = state.seats.length || 1;
  const occPct = Math.round((ins.length / totalSeats) * 100);

  const qLower = query.trim().toLowerCase();
  const filteredLogs = useMemo(() => {
    return state.att
      .slice()
      .reverse()
      .filter((x) => {
        const s = state.students.find((q) => q.id === x.sid);
        const searchStr = `${s?.name || ''} ${s?.uid || ''} ${x.seat}`.toLowerCase();
        const matchesSearch = !qLower || searchStr.includes(qLower);
        const matchesDate = !dateFilter || fmt(x.in) === dateFilter;
        return matchesSearch && matchesDate;
      });
  }, [state.att, state.students, qLower, dateFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredLogs.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const pagedLogs = filteredLogs.slice(startIdx, startIdx + PAGE_SIZE);

  const shiftText = (s) => {
    if (!s) return '-';
    const plan = getPlan(state.plans, s.plan);
    const shiftKey = getShiftFromTimeSlot(s.timeSlot, plan?.shift || 'day');
    if (shiftKey === 'day') return 'Morning · 06:00–16:00';
    if (shiftKey === 'night') return 'Night · 16:00–23:00';
    return 'Full day · 06:00–23:00';
  };

  return (
    <>
      <div className="att-kpis">
        <div className="att-stat-card">
          <div className="att-stat-ic gn">
            <NavIcon name="stu" />
          </div>
          <div className="att-stat-body">
            <span>Inside now</span>
            <b>{ins.length}</b>
            <small>Live in reading hall</small>
          </div>
        </div>

        <div className="att-stat-card">
          <div className="att-stat-ic ac">
            <NavIcon name="clock" />
          </div>
          <div className="att-stat-body">
            <span>Entries today</span>
            <b>{todayEntries}</b>
            <small>Recorded via Seat QR</small>
          </div>
        </div>

        <div className="att-stat-card">
          <div className="att-stat-ic nv">
            <NavIcon name="seat" />
          </div>
          <div className="att-stat-body">
            <span>Seats occupied</span>
            <b>
              {ins.length} <small className="att-cap">/ {state.seats.length}</small>
            </b>
            <small>{occPct}% hall occupancy</small>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <div>
            <h2>Inside now</h2>
            <div className="att-sub">Active students checked in by scanning Seat QR</div>
          </div>
          <span className="count-pill">{ins.length} active</span>
        </div>

        {ins.length > 0 ? (
          <div className="att-live-grid">
            {ins.map((x, idx) => {
              const s = state.students.find((q) => q.id === x.sid);
              if (!s) return null;
              return (
                <div className="att-live-card" key={`${x.sid}-${idx}`}>
                  <div className="att-live-top">
                    <Avatar person={s} />
                    <div className="att-live-info">
                      <b>{s.name}</b>
                      <small>
                        Seat {x.seat} · since {tm(x.in)}
                      </small>
                    </div>
                  </div>
                  <div className="att-live-foot">
                    {x.flag ? (
                      <span className="tag am">{x.flag}</span>
                    ) : (
                      <span className="tag gn">On shift</span>
                    )}
                    <button
                      type="button"
                      className="b s sm"
                      onClick={() => adminCheckInOut('out', s.phone, x.seat)}
                    >
                      Check out
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="empty">Nobody is inside right now.</div>
        )}
      </div>

      <div className="card">
        <div className="card-head">
          <div>
            <h2>Attendance log</h2>
            <div className="att-sub">History of all Seat QR check-ins and check-outs</div>
          </div>
          <span className="count-pill">{filteredLogs.length} records</span>
        </div>

        <div className="att-toolbar">
          <div className="srch">
            <SearchIcon />
            <input
              placeholder="Search student name, ID or seat..."
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="att-date-wrap">
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => {
                setDateFilter(e.target.value);
                setPage(1);
              }}
            />
            {(dateFilter || query) && (
              <button
                type="button"
                className="b s"
                onClick={() => {
                  setQuery('');
                  setDateFilter('');
                  setPage(1);
                }}
              >
                Clear
              </button>
            )}
          </div>
        </div>

        <div className="tw">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Student</th>
                <th>Seat</th>
                <th>Entry</th>
                <th>Exit</th>
                <th>Shift</th>
              </tr>
            </thead>
            <tbody>
              {pagedLogs.length > 0 ? (
                pagedLogs.map((x, idx) => {
                  const s = state.students.find((q) => q.id === x.sid);
                  return (
                    <tr key={`${x.sid}-${x.in}-${idx}`}>
                      <td>{fmt(x.in)}</td>
                      <td>
                        <div className="row" style={{ flexWrap: 'nowrap', gap: '10px' }}>
                          {s && <Avatar person={s} />}
                          <div>
                            <b>{s ? s.name : '-'}</b>
                            {s?.uid && <small className="mu">{s.uid}</small>}
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className="count-pill">{x.seat}</span>
                      </td>
                      <td>{tm(x.in)}</td>
                      <td>
                        {x.out ? (
                          tm(x.out)
                        ) : (
                          <span className="tag gn">Inside</span>
                        )}
                      </td>
                      <td>
                        <span className="stu-slot-pill">{shiftText(s)}</span>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} className="empty">
                    No attendance records found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {filteredLogs.length > PAGE_SIZE && (
          <div className="pager">
            <span className="pager-info">
              Showing {startIdx + 1}–{Math.min(startIdx + PAGE_SIZE, filteredLogs.length)} of{' '}
              {filteredLogs.length}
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
