import React, { useState } from 'react';
import { useLibrary } from '../../context/LibraryContext';
import { formatDuration, inr, isActive, isAddonActive } from '../../utils/library';
import { MoonIcon, NavIcon, SearchIcon, SunIcon, TrashIcon } from '../common/Icons';

export function PlansView() {
  const { state, openPlanModal, deletePlan } = useLibrary();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [confirmId, setConfirmId] = useState(null);

  const counts = {
    all: state.plans.length,
    seat: state.plans.filter((p) => p.type === 'seat').length,
    facility: state.plans.filter((p) => p.type === 'facility').length,
  };

  const qLower = query.toLowerCase();
  const filtered = state.plans.filter((p) => {
    const matchesSearch = p.name.toLowerCase().includes(qLower);
    const matchesType = filter === 'all' || p.type === filter;
    return matchesSearch && matchesType;
  });

  const seatPlans = filtered.filter((p) => p.type === 'seat');
  const facilityPlans = filtered.filter((p) => p.type === 'facility');

  const slotLabel = (sh) => {
    if (!sh) return '-';
    if (sh === 'all') return 'All time slots';
    if (sh === 'day') return 'Morning · 06:00–16:00';
    if (sh === 'night') return 'Night · 16:00–23:00';
    return 'Full day · 06:00–23:00';
  };

  const getActiveSubscribers = (p) => {
    if (p.type === 'seat') {
      return state.students.filter((s) => isActive(s) && s.plan === p.id).length;
    }
    return state.students.filter((s) =>
      s.addons.some((a) => a.plan === p.id && isAddonActive(a))
    ).length;
  };

  const renderDeleteAction = (p, activeUsers) => {
    if (confirmId === p.id) {
      return (
        <div className="row" style={{ gap: '6px' }}>
          <button
            type="button"
            className="b sm danger-btn"
            onClick={() => {
              deletePlan(p.id);
              setConfirmId(null);
            }}
          >
            Confirm
          </button>
          <button
            type="button"
            className="b s sm"
            onClick={() => setConfirmId(null)}
          >
            Cancel
          </button>
        </div>
      );
    }

    return (
      <button
        type="button"
        className="plan-del-btn"
        title="Delete plan"
        onClick={() => {
          if (activeUsers > 0) {
            deletePlan(p.id);
          } else {
            setConfirmId(p.id);
          }
        }}
      >
        <TrashIcon />
      </button>
    );
  };

  const getShiftTheme = (p) => {
    if (p.days === 1) return { cls: 'pass', icon: <NavIcon name="walk" />, tag: '1-Day Pass' };
    if (p.shift === 'day') return { cls: 'day', icon: <SunIcon />, tag: 'Morning' };
    if (p.shift === 'night') return { cls: 'night', icon: <MoonIcon />, tag: 'Night' };
    if (p.shift === 'all') return { cls: 'all', icon: <NavIcon name="plan" />, tag: 'All Slots' };
    return { cls: 'full', icon: <NavIcon name="clock" />, tag: 'Full Day' };
  };

  const renderSeatCard = (p) => {
    const activeUsers = getActiveSubscribers(p);
    const theme = getShiftTheme(p);
    return (
      <div className={`plan-card plan-v2 ${theme.cls}`} key={p.id}>
        <div className="plan-v2-head">
          <div className="plan-v2-id">
            <span className={`plan-v2-ic ${theme.cls}`}>{theme.icon}</span>
            <div style={{ minWidth: 0 }}>
              <div className="plan-card-title">{p.name}</div>
              <div className="plan-slot-line">
                <span>{slotLabel(p.shift)}</span>
              </div>
            </div>
          </div>

          <div className="plan-v2-right">
            <span className="plan-dur-pill">{formatDuration(p.days)}</span>
            {renderDeleteAction(p, activeUsers)}
          </div>
        </div>

        <div className="plan-v2-bottom">
          <div className="plan-price-row">
            <b>{inr(p.price)}</b>
            <span>{p.days === 1 ? '/ pass' : `/ ${p.days}d`}</span>
          </div>

          <span className={`plan-users-pill ${activeUsers > 0 ? 'has' : ''}`}>
            <i />
            {activeUsers} active {activeUsers === 1 ? 'member' : 'members'}
          </span>
        </div>
      </div>
    );
  };

  const renderFacilityCard = (p) => {
    const activeUsers = getActiveSubscribers(p);
    return (
      <div className="plan-card plan-v2 fac-v2" key={p.id}>
        <div className="plan-v2-head">
          <div className="plan-v2-id">
            <span className="plan-v2-ic fac">
              <NavIcon name="plan" style={{ width: '18px', height: '18px' }} />
            </span>
            <div style={{ minWidth: 0 }}>
              <div className="plan-card-title">{p.name}</div>
              <div className="plan-slot-line">
                <span>{formatDuration(p.days)}</span>
                {p.description ? ` · ${p.description}` : ''}
              </div>
            </div>
          </div>

          <div className="plan-v2-right">
            <span className="tag am plan-fac-tag">Add-on</span>
            {renderDeleteAction(p, activeUsers)}
          </div>
        </div>

        <div className="plan-v2-bottom">
          <div className="plan-price-row">
            <b>{inr(p.price)}</b>
            <span>{!p.days ? 'one-time' : `/ ${p.days}d`}</span>
          </div>

          <span className={`plan-users-pill ${activeUsers > 0 ? 'has' : ''}`}>
            <i />
            {activeUsers} active {activeUsers === 1 ? 'student' : 'students'}
          </span>
        </div>
      </div>
    );
  };

  return (
    <>
      <div className="bar2 plans-toolbar">
        <div className="srch plans-srch">
          <SearchIcon />
          <input
            placeholder="Search plans by name"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="chips plans-chips">
          {[
            ['all', 'All'],
            ['seat', 'Seat plans'],
            ['facility', 'Facilities'],
          ].map(([key, label]) => (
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
        <button type="button" className="b plans-add-btn" onClick={openPlanModal}>
          <NavIcon name="plan" /> Add plan
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="card">
          <div className="empty">No matching plans found.</div>
        </div>
      ) : (
        <>
          {seatPlans.length > 0 && (
            <div style={{ marginBottom: '26px' }}>
              <div className="plan-sec-head">
                <h2>Seat Membership Plans</h2>
                <span className="count-pill">{seatPlans.length}</span>
              </div>
              <div className="plans-grid">{seatPlans.map(renderSeatCard)}</div>
            </div>
          )}

          {facilityPlans.length > 0 && (
            <div>
              <div className="plan-sec-head">
                <h2>Facilities & Add-ons</h2>
                <span className="count-pill">{facilityPlans.length}</span>
              </div>
              <div className="fac-grid">{facilityPlans.map(renderFacilityCard)}</div>
            </div>
          )}
        </>
      )}
    </>
  );
}
