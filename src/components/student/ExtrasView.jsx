import React, { useState } from 'react';
import { useLibrary } from '../../context/LibraryContext';
import { formatDuration, inr, isAddonActive } from '../../utils/library';
import { LockIcon, NavIcon, PhoneIcon } from '../common/Icons';

export function ExtrasView() {
  const { state, currentStudent: s, addComplaint, setView } = useLibrary();
  const [contactPlan, setContactPlan] = useState(null);
  const [note, setNote] = useState('');

  if (!s) return null;

  const facilities = state.plans.filter((p) => p.type === 'facility');

  const getAddonForPlan = (planId) =>
    (s.addons || []).find((x) => x.plan === planId) || null;

  const myExtras = facilities.filter((p) => Boolean(getAddonForPlan(p.id)));
  const otherExtras = facilities.filter((p) => !getAddonForPlan(p.id));

  const openContactModal = (plan, existingAddon) => {
    const active = existingAddon && isAddonActive(existingAddon);
    const defaultMsg = active
      ? `Hi Admin, I would like to extend my ${plan.name}${
          existingAddon.unit ? ` (#${existingAddon.unit})` : ''
        } (${inr(plan.price)} / ${formatDuration(plan.days)}).`
      : `Hi Admin, I would like to get ${plan.name} (${inr(plan.price)} / ${formatDuration(
          plan.days
        )}).`;
    setNote(defaultMsg);
    setContactPlan({ plan, existingAddon });
  };

  const handleSendRequest = () => {
    const ok = addComplaint('Facilities', note);
    if (ok) {
      setContactPlan(null);
      setNote('');
    }
  };

  const renderPlanCard = (p) => {
    const existing = getAddonForPlan(p.id);
    const addon = existing && isAddonActive(existing) ? existing : null;
    const expiredAddon = existing && !isAddonActive(existing) ? existing : null;
    const isLocker = p.name.toLowerCase().includes('locker');

    return (
      <div
        className={`card extra-card ${addon ? 'is-active' : ''}`}
        key={p.id}
      >
        <div className="extra-card-top">
          <div className="extra-card-ic">
            {isLocker ? <LockIcon /> : <NavIcon name="plan" />}
          </div>
          <div className="extra-card-title">
            <h2>{p.name}</h2>
            <span>{formatDuration(p.days)}</span>
          </div>
          <span
            className={`tag ${addon ? 'gn' : expiredAddon ? 'rd' : ''}`}
            style={
              !addon && !expiredAddon
                ? { background: 'var(--mt)', color: 'var(--mu)' }
                : undefined
            }
          >
            {addon ? 'Active' : expiredAddon ? 'Expired' : 'Available'}
          </span>
        </div>

        <div className="extra-price-box">
          <b>{inr(p.price)}</b>
          <span>/ {formatDuration(p.days)}</span>
        </div>

        <div className="extra-card-body">
          {addon ? (
            <div className="extra-status-box gn">
              <b>
                {addon.unit ? `Assigned Unit #${addon.unit}` : 'Facility Active'}
              </b>
              <small>
                {addon.oneTime || !addon.end
                  ? 'One-time add-on (No expiry)'
                  : `Valid till ${addon.end}`}
              </small>
            </div>
          ) : expiredAddon ? (
            <div className="extra-status-box rd">
              <b>
                {expiredAddon.unit
                  ? `Previous Unit #${expiredAddon.unit}`
                  : 'Plan Expired'}
              </b>
              <small>Expired on {expiredAddon.end}</small>
            </div>
          ) : (
            <div className="extra-status-box">
              <b>
                {p.trackUnits && p.maxUnits
                  ? `${p.maxUnits} units available`
                  : 'Admin approval required'}
              </b>
              <small>
                {p.description ||
                  'Contact the library admin desk to add this plan to your account'}
              </small>
            </div>
          )}
        </div>

        <button
          type="button"
          className={`b extra-cta ${addon ? 's' : ''}`}
          onClick={() => openContactModal(p, existing)}
        >
          <PhoneIcon />
          <span>
            {addon
              ? 'Contact Admin to Extend'
              : expiredAddon
              ? 'Contact Admin to Renew'
              : 'Contact Admin'}
          </span>
        </button>
      </div>
    );
  };

  return (
    <div className="extra-wrap">
      {myExtras.length > 0 && (
        <section className="extra-section">
          <div className="extra-sec-head">
            <div>
              <h2>Your Active &amp; Taken Plans</h2>
              <div className="att-sub">Add-ons currently linked to your account</div>
            </div>
            <span className="count-pill">{myExtras.length}</span>
          </div>
          <div className="extra-cards-grid">{myExtras.map(renderPlanCard)}</div>
        </section>
      )}

      {otherExtras.length > 0 && (
        <section className="extra-section">
          <div className="extra-sec-head">
            <div>
              <h2>Available Plans</h2>
              <div className="att-sub">
                Request any add-on plan from the library admin
              </div>
            </div>
            <span className="count-pill">{otherExtras.length}</span>
          </div>
          <div className="extra-cards-grid">{otherExtras.map(renderPlanCard)}</div>
        </section>
      )}

      {facilities.length === 0 && (
        <div className="card">
          <div className="empty">No extra add-on plans created by admin yet.</div>
        </div>
      )}

      {contactPlan && (
        <div
          id="md"
          onClick={(e) => {
            if (e.target.id === 'md') setContactPlan(null);
          }}
        >
          <div className="mb wide">
            <div className="reg-head">
              <div>
                <h2>Contact Admin</h2>
                <small>
                  {contactPlan.plan.name} · {inr(contactPlan.plan.price)} /{' '}
                  {formatDuration(contactPlan.plan.days)}
                </small>
              </div>
              <button
                type="button"
                className="b s sm"
                onClick={() => setContactPlan(null)}
              >
                Close
              </button>
            </div>

            <div className="reg-body">
              <div className="al am" style={{ marginBottom: 0 }}>
                Add-on plans are activated directly by the Library Admin desk. Send a request below or visit the front desk.
              </div>

              <label>
                Message to Admin
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Write your request for admin..."
                />
              </label>
            </div>

            <div className="reg-foot">
              <button
                type="button"
                className="b s sm"
                onClick={() => {
                  setContactPlan(null);
                  setView('help');
                }}
              >
                Open Help Chat
              </button>
              <div className="row" style={{ gap: '8px' }}>
                <button
                  type="button"
                  className="b s"
                  onClick={() => setContactPlan(null)}
                >
                  Cancel
                </button>
                <button type="button" className="b" onClick={handleSendRequest}>
                  Send Request to Admin
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
