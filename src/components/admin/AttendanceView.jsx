import React, { useMemo, useState } from 'react';
import { useLibrary } from '../../context/LibraryContext';
import { fmt, getPlan, getShiftFromTimeSlot, tm, today } from '../../utils/library';
import { Avatar } from '../common/Avatar';
import { NavIcon, SearchIcon } from '../common/Icons';

const PAGE_SIZE = 8;

export function AttendanceView() {
  const { state, adminCheckInOut } = useLibrary();
  const todayStr = today();
  const [query, setQuery] = useState('');
  const [dateFilter, setDateFilter] = useState(todayStr);
  const [page, setPage] = useState(1);

  const ins = state.att.filter((x) => !x.out);
  const todayEntries = state.att.filter((x) => fmt(x.in) === todayStr).length;
  const totalSeats = state.seats.length || 1;
  const occPct = Math.round((ins.length / totalSeats) * 100);

  const qLower = query.trim().toLowerCase();
  const filteredLogs = useMemo(() => {
    return state.att
      .slice()
      .filter((x) => {
        const s = state.students.find((q) => q.id === x.sid);
        const searchStr = `${s?.name || ''} ${s?.uid || ''} ${x.seat}`.toLowerCase();
        const matchesSearch = !qLower || searchStr.includes(qLower);
        const matchesDate = fmt(x.in) === (dateFilter || todayStr);
        return matchesSearch && matchesDate;
      })
      .sort((a, b) => {
        // Show currently inside students at the top, then latest entry first
        if (!a.out && b.out) return -1;
        if (a.out && !b.out) return 1;
        return (b.in || 0) - (a.in || 0);
      });
  }, [state.att, state.students, qLower, dateFilter, todayStr]);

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
            <h2>Attendance log</h2>
            <div className="att-sub">
              {dateFilter === todayStr
                ? `Showing today's Seat QR check-ins (${todayStr})`
                : `Showing Seat QR check-ins for ${dateFilter}`}
            </div>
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
                setDateFilter(e.target.value || todayStr);
                setPage(1);
              }}
            />
            {(dateFilter !== todayStr || query) && (
              <button
                type="button"
                className="b s"
                onClick={() => {
                  setQuery('');
                  setDateFilter(todayStr);
                  setPage(1);
                }}
              >
                Today
              </button>
            )}
          </div>
        </div>

        {/* Desktop Table */}
        <div className="tw att-desk-only">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Student</th>
                <th>Seat</th>
                <th>Entry</th>
                <th>Exit</th>
                <th>Shift</th>
                <th style={{ textAlign: 'right' }}>Action</th>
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
                          <div className="row" style={{ gap: '6px', flexWrap: 'nowrap' }}>
                            <span className="tag gn">Inside</span>
                            {x.flag && <span className="tag am">{x.flag}</span>}
                          </div>
                        )}
                      </td>
                      <td>
                        <span className="stu-slot-pill">{shiftText(s)}</span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {!x.out && s ? (
                          <button
                            type="button"
                            className="b s sm"
                            onClick={() => adminCheckInOut('out', s.phone, x.seat)}
                          >
                            Check out
                          </button>
                        ) : (
                          <span className="mu">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} className="empty">
                    No attendance records found for {dateFilter}.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile App-Style Attendance Cards */}
        <div className="att-mob-cards">
          {pagedLogs.length > 0 ? (
            pagedLogs.map((x, idx) => {
              const s = state.students.find((q) => q.id === x.sid);
              return (
                <div className="stu-mcard" key={`m-${x.sid}-${x.in}-${idx}`}>
                  <div className="stu-mcard-top">
                    <div className="row" style={{ flexWrap: 'nowrap', gap: '10px', minWidth: 0 }}>
                      {s && <Avatar person={s} />}
                      <div style={{ minWidth: 0 }}>
                        <b className="stu-mcard-name">{s ? s.name : '-'}</b>
                        <small className="mu stu-mcard-meta">
                          {s?.uid || '-'} · {fmt(x.in)}
                        </small>
                      </div>
                    </div>
                    <span className="count-pill" style={{ flexShrink: 0 }}>
                      Seat {x.seat}
                    </span>
                  </div>

                  <div className="att-mcard-times">
                    <div>
                      <small className="mu">Entry</small>
                      <b>{tm(x.in)}</b>
                    </div>
                    <span className="att-arrow">→</span>
                    <div>
                      <small className="mu">Exit</small>
                      {x.out ? (
                        <b>{tm(x.out)}</b>
                      ) : (
                        <span className="tag gn">Inside</span>
                      )}
                    </div>
                  </div>

                  <div className="stu-mcard-foot">
                    <span className="stu-slot-pill">{shiftText(s)}</span>
                    {!x.out && s ? (
                      <button
                        type="button"
                        className="b s sm"
                        onClick={() => adminCheckInOut('out', s.phone, x.seat)}
                      >
                        Check out
                      </button>
                    ) : x.flag ? (
                      <span className="tag am">{x.flag}</span>
                    ) : (
                      <span className="tag">Done</span>
                    )}
                  </div>
                </div>
              );
            })
          ) : (
            <div className="att-empty-box">
              <NavIcon name="clock" />
              <b>No attendance for {dateFilter === todayStr ? 'today' : dateFilter}</b>
              <small className="mu">Pick another date above to view past check-ins.</small>
            </div>
          )}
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
