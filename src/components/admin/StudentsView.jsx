import React, { useState, useEffect } from 'react';
import { useLibrary } from '../../context/LibraryContext';
import {
  diffDays,
  getPlan,
  isAddonActive,
  getShiftFromTimeSlot,
} from '../../utils/library';
import { Avatar } from '../common/Avatar';
import { AlertIcon, NavIcon, SearchIcon, UserIcon } from '../common/Icons';

export function StudentsView() {
  const {
    state,
    openRegisterModal,
    openProfileModal,
  } = useLibrary();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('active');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 5;

  const getStatusKey = (s) => (diffDays(s.end) < 0 ? 'expired' : 'active');

  const counts = { total: state.students.length, active: 0, expired: 0 };
  state.students.forEach((s) => {
    counts[getStatusKey(s)]++;
  });

  const chips = [
    ['active', 'Active'],
    ['expired', 'Expired'],
  ];

  const qLower = query.toLowerCase();
  const filtered = state.students.filter((s) => {
    const searchStr = `${s.name} ${s.uid} ${s.phone} ${s.idProof || ''}`.toLowerCase();
    const matchesSearch = searchStr.includes(qLower);
    const matchesFilter = getStatusKey(s) === filter;
    return matchesSearch && matchesFilter;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const pagedStudents = filtered.slice(startIdx, startIdx + PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [query, filter]);

  const compactSlot = (s, plan) => {
    const shiftKey = getShiftFromTimeSlot(s.timeSlot, plan?.shift || 'day');
    if (shiftKey === 'day') return 'Morning · 06:00–16:00';
    if (shiftKey === 'night') return 'Night · 16:00–23:00';
    return 'Full day · 06:00–23:00';
  };

  return (
    <>
      <div className="stu-kpis">
        <button
          type="button"
          className={`stu-stat-card ${filter === 'active' ? 'on' : ''}`}
          onClick={() => setFilter('active')}
        >
          <div className="stu-stat-ic ac">
            <NavIcon name="stu" />
          </div>
          <div className="stu-stat-body">
            <span>Total students</span>
            <b>{counts.total}</b>
          </div>
          <span className="tag gn">{counts.active} Active</span>
        </button>

        <button
          type="button"
          className={`stu-stat-card exp ${filter === 'expired' ? 'on' : ''}`}
          onClick={() => setFilter('expired')}
        >
          <div className="stu-stat-ic rd">
            <AlertIcon />
          </div>
          <div className="stu-stat-body">
            <span>Expired</span>
            <b>{counts.expired}</b>
          </div>
          <span className="tag rd">
            {counts.expired > 0 ? 'Needs renewal' : 'All clear'}
          </span>
        </button>
      </div>

      <div className="bar2 stu-toolbar">
        <div className="srch stu-srch">
          <SearchIcon />
          <input
            id="sq"
            placeholder="Search by name, ID, mobile or ID proof"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="chips stu-chips">
          {chips.map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`fc ${filter === key ? 'on' : ''}`}
              onClick={() => setFilter(key)}
            >
              {label} <b>{counts[key]}</b>
            </button>
          ))}
        </div>
        <button type="button" className="b stu-reg-btn" onClick={openRegisterModal}>
          <NavIcon name="walk" /> Register student
        </button>
      </div>

      <div className="card stu-list-card">
        {/* Desktop Table */}
        <div className="tw stu-desk-only">
          <table className="stu-table">
            <thead>
              <tr>
                <th>Student</th>
                <th>Plan & time slot</th>
                <th>Validity</th>
                <th>Add-ons</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {pagedStudents.length > 0 ? (
                pagedStudents.map((s) => {
                  const isStuActive = diffDays(s.end) >= 0;
                  const p = getPlan(state.plans, s.plan) || {
                    name: 'Plan',
                    days: 30,
                    shift: 'full',
                  };
                  const addons = s.addons || [];

                  return (
                    <tr key={s.id}>
                      <td>
                        <div className="row" style={{ flexWrap: 'nowrap', gap: '12px' }}>
                          <Avatar person={s} />
                          <div style={{ minWidth: 0 }}>
                            <b style={{ display: 'block', fontSize: '14px' }}>{s.name}</b>
                            <small className="mu">
                              {s.uid} · {s.phone}
                            </small>
                            {s.idProof && (
                              <small className="mu">ID: {s.idProof}</small>
                            )}
                          </div>
                        </div>
                      </td>

                      <td>
                        <b style={{ display: 'block' }}>{p.name}</b>
                        <div className="row" style={{ gap: '6px', marginTop: '4px' }}>
                          <span className="stu-slot-pill">{compactSlot(s, p)}</span>
                          {s.seat && <span className="count-pill">Seat {s.seat}</span>}
                        </div>
                      </td>

                      <td>
                        <div className="row" style={{ gap: '8px', flexWrap: 'nowrap' }}>
                          <span className={`tag ${isStuActive ? 'gn' : 'rd'}`}>
                            {isStuActive ? 'Active' : 'Expired'}
                          </span>
                          <small className="mu" style={{ fontWeight: 600 }}>
                            {s.end}
                          </small>
                        </div>
                      </td>

                      <td>
                        <div className="row" style={{ gap: '6px' }}>
                          {addons.length > 0 ? (
                            addons.map((a, idx) => {
                              const active = isAddonActive(a);
                              const addonName = getPlan(state.plans, a.plan)?.name || 'Facility';
                              const unitText = a.unit ? ` #${a.unit}` : '';
                              return (
                                <span
                                  className={`tag ${active ? 'am' : 'rd'}`}
                                  key={idx}
                                  title={
                                    active
                                      ? a.oneTime || !a.end
                                        ? 'One-time (Active)'
                                        : `Valid till ${a.end}`
                                      : `Expired on ${a.end}`
                                  }
                                >
                                  {addonName}
                                  {unitText}
                                  {!active ? ' · Expired' : ''}
                                </span>
                              );
                            })
                          ) : (
                            <span className="mu" style={{ color: 'var(--mu)' }}>—</span>
                          )}
                        </div>
                      </td>

                      <td>
                        <div
                          className="row"
                          style={{ flexWrap: 'nowrap', justifyContent: 'flex-end' }}
                        >
                          <button
                            type="button"
                            className="b s sm"
                            onClick={() => openProfileModal(s.id)}
                          >
                            <UserIcon /> Profile
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={5} className="empty">
                    No students match your search or filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile App-Style Student Cards */}
        <div className="stu-mob-cards">
          {pagedStudents.length > 0 ? (
            pagedStudents.map((s) => {
              const isStuActive = diffDays(s.end) >= 0;
              const p = getPlan(state.plans, s.plan) || {
                name: 'Plan',
                days: 30,
                shift: 'full',
              };
              const addons = s.addons || [];
              return (
                <div key={s.id} className="stu-mcard">
                  <div className="stu-mcard-top">
                    <div className="row" style={{ flexWrap: 'nowrap', gap: '10px', minWidth: 0 }}>
                      <Avatar person={s} />
                      <div style={{ minWidth: 0 }}>
                        <b className="stu-mcard-name">{s.name}</b>
                        <small className="mu stu-mcard-meta">
                          {s.uid} · {s.phone}
                        </small>
                      </div>
                    </div>
                    <span className={`tag ${isStuActive ? 'gn' : 'rd'}`} style={{ flexShrink: 0 }}>
                      {isStuActive ? 'Active' : 'Expired'}
                    </span>
                  </div>

                  <div className="stu-mcard-pills">
                    <span className="stu-mcard-plan">{p.name}</span>
                    <span className="stu-slot-pill">{compactSlot(s, p)}</span>
                    {s.seat && <span className="count-pill">Seat {s.seat}</span>}
                    {addons.map((a, idx) => {
                      const active = isAddonActive(a);
                      const addonName = getPlan(state.plans, a.plan)?.name || 'Facility';
                      return (
                        <span key={idx} className={`tag ${active ? 'am' : 'rd'}`}>
                          {addonName}{a.unit ? ` #${a.unit}` : ''}
                        </span>
                      );
                    })}
                  </div>

                  <div className="stu-mcard-foot">
                    <small className="mu">
                      {isStuActive ? 'Valid till' : 'Expired'} <b>{s.end}</b>
                    </small>
                    <button
                      type="button"
                      className="b s sm"
                      onClick={() => openProfileModal(s.id)}
                    >
                      <UserIcon /> Profile
                    </button>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="empty" style={{ textAlign: 'center', padding: '20px 0' }}>
              No students match your search.
            </div>
          )}
        </div>

        {filtered.length > 0 && (
          <div className="pager">
            <span className="pager-info">
              Showing {startIdx + 1}–{Math.min(startIdx + PAGE_SIZE, filtered.length)} of{' '}
              {filtered.length}
            </span>
            <div className="pager-btns">
              <button
                type="button"
                className="b s sm"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                ← Prev
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`pager-num ${n === safePage ? 'on' : ''}`}
                  onClick={() => setPage(n)}
                >
                  {n}
                </button>
              ))}
              <button
                type="button"
                className="b s sm"
                disabled={safePage >= totalPages}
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
