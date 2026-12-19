import React, { useState } from 'react';
import { useLibrary } from '../../context/LibraryContext';
import {
  SH,
  getSeatPlans,
  inr,
  tm,
  today,
} from '../../utils/library';
import { SeatMap } from '../common/SeatMap';
import { CheckIcon, NavIcon } from '../common/Icons';

const slotText = (shift) => {
  if (shift === 'day') return 'Half day · Morning';
  if (shift === 'night') return 'Half day · Night';
  if (shift === 'all') return 'All slots';
  return 'Full day';
};

export function WalkInView() {
  const {
    state,
    bookWalkIn,
    releaseWalkIn,
    openReceipt,
    openPlanModal,
  } = useLibrary();

  const allSeatPlans = getSeatPlans(state.plans);
  const oneDayPlans = allSeatPlans.filter((p) => p.days === 1);
  const availablePlans = oneDayPlans.length > 0 ? oneDayPlans : allSeatPlans;

  const [planId, setPlanId] = useState(
    availablePlans[0] ? String(availablePlans[0].id) : ''
  );
  const [shift, setShift] = useState(
    availablePlans[0]?.shift && availablePlans[0].shift !== 'all'
      ? availablePlans[0].shift
      : 'full'
  );
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [mode, setMode] = useState('Cash');

  const selectedPlan =
    availablePlans.find((p) => String(p.id) === String(planId)) ||
    availablePlans[0] ||
    null;

  const liveOccupiedSeats = new Set(
    state.att.filter((x) => !x.out && x.seat).map((x) => x.seat)
  );
  const emptySeatsCount = state.seats.filter(
    (q) => !liveOccupiedSeats.has(q)
  ).length;

  const todayStr = today();
  const todayWalkins = (state.walkins || [])
    .filter((w) => w.date === todayStr)
    .slice()
    .reverse();
  const seatedNow = todayWalkins.filter((w) => w.status === 'seated');
  const walkinIncomeToday = todayWalkins.reduce(
    (sum, w) => sum + (Number(w.amt) || 0),
    0
  );

  const handlePlanChange = (nextId) => {
    setPlanId(nextId);
    const nextPlan = availablePlans.find((p) => String(p.id) === String(nextId));
    if (nextPlan && nextPlan.shift && nextPlan.shift !== 'all') {
      setShift(nextPlan.shift);
    }
  };

  const handleShiftChange = (nextShift) => {
    setShift(nextShift);
    const matchingPlan = availablePlans.find((p) => p.shift === nextShift);
    if (matchingPlan) {
      setPlanId(String(matchingPlan.id));
    } else {
      const anySlotPlan = availablePlans.find((p) => p.shift === 'all');
      if (anySlotPlan) setPlanId(String(anySlotPlan.id));
    }
  };

  const hasExactShiftPlan = availablePlans.some(
    (p) => p.shift === shift || p.shift === 'all'
  );

  const handleAssign = (e) => {
    e.preventDefault();
    if (!selectedPlan) return;
    const ok = bookWalkIn({
      name,
      phone,
      planId: selectedPlan.id,
      shift,
      fee: selectedPlan.price,
      mode,
    });
    if (ok) {
      setName('');
      setPhone('');
    }
  };

  const planPrice = selectedPlan ? Number(selectedPlan.price) || 0 : 0;

  return (
    <>
      <div className="att-kpis">
        <div className="att-stat-card">
          <div className="att-stat-ic gn">
            <NavIcon name="seat" />
          </div>
          <div className="att-stat-body">
            <span>Empty seats</span>
            <b>
              {emptySeatsCount}{' '}
              <small className="att-cap">/ {state.seats.length}</small>
            </b>
            <small>
              {liveOccupiedSeats.size} sitting now via QR
            </small>
          </div>
        </div>

        <div className="att-stat-card">
          <div className="att-stat-ic nv">
            <NavIcon name="walk" />
          </div>
          <div className="att-stat-body">
            <span>Active passes</span>
            <b>{seatedNow.length}</b>
            <small>{todayWalkins.length} pass(es) issued today</small>
          </div>
        </div>

        <div className="att-stat-card">
          <div className="att-stat-ic ac">
            <NavIcon name="rev" />
          </div>
          <div className="att-stat-body">
            <span>Today&apos;s fee</span>
            <b>{inr(walkinIncomeToday)}</b>
            <small>
              {selectedPlan
                ? `${selectedPlan.name}: ${inr(planPrice)}`
                : 'No 1-day plan'}
            </small>
          </div>
        </div>
      </div>

      <div className="walk-grid">
        <div className="card">
          <div className="card-head walk-head">
            <div style={{ minWidth: 0 }}>
              <h2>Live Hall Seats</h2>
              <div className="att-sub">
                Live sitting status vs empty desks
              </div>
            </div>
            <span className="count-pill">{emptySeatsCount} empty</span>
          </div>

          <SeatMap liveOnly={true} clickable={false} />
        </div>

        <form className="card walk-panel" onSubmit={handleAssign}>
          <div className="card-head" style={{ marginBottom: '12px' }}>
            <div>
              <h2>Issue 1-Day Pass</h2>
              <div className="att-sub">
                Select Half Day or Full Day plan for a 1-day visitor
              </div>
            </div>
          </div>

          <div className="walk-fields">
            <label>
              1-Day Plan (Half Day / Full Day)
              <select
                value={selectedPlan ? String(selectedPlan.id) : ''}
                onChange={(e) => handlePlanChange(e.target.value)}
              >
                {availablePlans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {slotText(p.shift)} · {inr(p.price)}
                  </option>
                ))}
              </select>
            </label>

            {(oneDayPlans.length === 0 || !hasExactShiftPlan) && (
              <div className="walk-plan-note">
                <span>
                  {oneDayPlans.length === 0
                    ? 'No 1-day plan created yet.'
                    : `No 1-day plan specifically for ${slotText(shift)}.`}
                </span>
                <button
                  type="button"
                  className="b s sm"
                  onClick={openPlanModal}
                >
                  + Add plan
                </button>
              </div>
            )}

            <label>
              Half Day / Full Day Slot
              <div className="walk-slot-pills">
                {[
                  { key: 'full', label: 'Full Day' },
                  { key: 'day', label: 'Half · Morning' },
                  { key: 'night', label: 'Half · Night' },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    className={shift === opt.key ? 'on' : ''}
                    onClick={() => handleShiftChange(opt.key)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </label>

            <label>
              Visitor name (optional)
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Rohan Verma (defaults to Walk-in Guest)"
              />
            </label>

            <label>
              Mobile number (optional)
              <input
                inputMode="numeric"
                maxLength={10}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="10 digits (optional)"
              />
            </label>

            <div className="walk-two">
              <div>
                <span className="walk-lbl">Plan fee</span>
                <div className="walk-fee-box">{inr(planPrice)}</div>
              </div>

              <div>
                <span className="walk-lbl">Payment mode</span>
                <div className="walk-pay-toggle">
                  {['Cash', 'UPI'].map((m) => (
                    <button
                      key={m}
                      type="button"
                      className={mode === m ? 'on' : ''}
                      onClick={() => setMode(m)}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <button
            type="submit"
            className="b"
            style={{ width: '100%', marginTop: '16px', height: '44px' }}
            disabled={!selectedPlan}
          >
            <CheckIcon />
            Issue 1-Day Pass · Collect {inr(planPrice)}
          </button>
        </form>
      </div>

      <div className="card">
        <div className="card-head">
          <div>
            <h2>Today&apos;s 1-Day Passes</h2>
            <div className="att-sub">
              Visitors with a 1-day pass today
            </div>
          </div>
          <span className="count-pill">{todayWalkins.length} today</span>
        </div>

        <div className="tw walk-desk-tw">
          <table>
            <thead>
              <tr>
                <th>Visitor</th>
                <th>Plan &amp; Shift</th>
                <th>Entry</th>
                <th>Fee</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {todayWalkins.length > 0 ? (
                todayWalkins.map((w) => (
                  <tr key={w.id}>
                    <td>
                      <b>{w.name}</b>
                      {w.phone && <small className="mu">{w.phone}</small>}
                    </td>
                    <td>
                      <span className="stu-slot-pill">
                        {w.planName || `${SH[w.shift]?.n || 'Full day'}`}
                      </span>
                    </td>
                    <td>{tm(w.checkIn)}</td>
                    <td>
                      <b>{inr(w.amt)}</b>{' '}
                      <small className="mu" style={{ display: 'inline' }}>
                        · {w.mode}
                      </small>
                    </td>
                    <td>
                      {w.status === 'seated' ? (
                        <span className="tag gn">Inside</span>
                      ) : (
                        <span className="tag">
                          Left {w.checkOut ? tm(w.checkOut) : ''}
                        </span>
                      )}
                    </td>
                    <td>
                      <div
                        className="row"
                        style={{ justifyContent: 'flex-end', flexWrap: 'nowrap' }}
                      >
                        {w.status === 'seated' && (
                          <button
                            type="button"
                            className="b sm"
                            onClick={() => releaseWalkIn(w.id)}
                          >
                            Mark left
                          </button>
                        )}
                        {w.payId && (
                          <button
                            type="button"
                            className="b s sm"
                            onClick={() => openReceipt(w.payId)}
                          >
                            Receipt
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="empty">
                    No 1-day walk-in visitors today yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="walk-mob-cards">
          {todayWalkins.length > 0 ? (
            todayWalkins.map((w) => (
              <div className="walk-mob-card" key={w.id}>
                <div className="walk-mob-top">
                  <div style={{ minWidth: 0 }}>
                    <b>{w.name}</b>
                    {w.phone && <span className="walk-mob-phone">{w.phone}</span>}
                  </div>
                  {w.status === 'seated' ? (
                    <span className="tag gn">Inside</span>
                  ) : (
                    <span className="tag">
                      Left {w.checkOut ? tm(w.checkOut) : ''}
                    </span>
                  )}
                </div>
                <div className="walk-mob-meta">
                  <span className="stu-slot-pill">
                    {w.planName || `${SH[w.shift]?.n || 'Full day'}`}
                  </span>
                  <span className="walk-mob-dot">·</span>
                  <span>Entry {tm(w.checkIn)}</span>
                  <span className="walk-mob-fee">
                    {inr(w.amt)} <small>{w.mode}</small>
                  </span>
                </div>
                {(w.status === 'seated' || w.payId) && (
                  <div className="walk-mob-actions">
                    {w.status === 'seated' && (
                      <button
                        type="button"
                        className="b sm"
                        onClick={() => releaseWalkIn(w.id)}
                      >
                        Mark left
                      </button>
                    )}
                    {w.payId && (
                      <button
                        type="button"
                        className="b s sm"
                        onClick={() => openReceipt(w.payId)}
                      >
                        Receipt
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))
          ) : (
            <div className="walk-mob-empty">
              <NavIcon name="walk" />
              <span>No 1-day passes issued today yet.</span>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
