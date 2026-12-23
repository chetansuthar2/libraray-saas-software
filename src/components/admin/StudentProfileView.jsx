import React, { useState } from 'react';
import { useLibrary } from '../../context/LibraryContext';
import {
  formatDuration,
  diffDays,
  fmt,
  getPlan,
  getStatus,
  inr,
  isAddonActive,
  today,
  getShiftFromTimeSlot,
} from '../../utils/library';
import {
  buildFormattedLoginText,
  buildFormattedReceiptEmail,
  downloadReceiptPdf,
  getReceiptPdfFile,
} from '../../utils/receiptPdf';
import { Avatar } from '../common/Avatar';
import { UserIcon, LockIcon, NavIcon, ShareIcon } from '../common/Icons';

export function StudentProfileView() {
  const {
    state,
    activeTenant,
    profileStudentId,
    setView,
    renewStudent,
    openAddonModal,
    openReceipt,
    updateStudentPassword,
    showToast,
  } = useLibrary();

  const [editingPw, setEditingPw] = useState(false);
  const [nextStuPw, setNextStuPw] = useState('');

  const s = state.students.find((q) => q.id === profileStudentId);
  if (!s) {
    return (
      <div className="card">
        <div className="empty">Student not found.</div>
        <button type="button" className="b s" onClick={() => setView('stu')}>
          ← Back to Students
        </button>
      </div>
    );
  }

  const p = getPlan(state.plans, s.plan) || {
    name: 'Plan',
    days: 30,
    price: 0,
    shift: 'full',
  };
  const st = getStatus(s);
  const d = diffDays(s.end);
  const totalDays = p.days || 30;
  const pct = Math.max(0, Math.min(100, ((d + 1) / totalDays) * 100));
  const barCol =
    st[1] === 'rd' ? 'var(--rd)' : st[1] === 'am' ? 'var(--am)' : 'var(--gn)';

  const shiftKey = getShiftFromTimeSlot(s.timeSlot, p.shift || 'day');
  const slotShort =
    shiftKey === 'day'
      ? 'Morning · 06:00–16:00'
      : shiftKey === 'night'
      ? 'Night · 16:00–23:00'
      : 'Full day · 06:00–23:00';

  const openVisit = state.att.find((x) => x.sid === s.id && !x.out);
  const month = today().slice(0, 7);
  const monthVisits = state.att.filter(
    (x) => x.sid === s.id && fmt(x.in).startsWith(month) && x.out
  );
  const monthHours = monthVisits.reduce((a, x) => a + (x.out - x.in) / 36e5, 0);
  const monthDays = new Set(monthVisits.map((x) => fmt(x.in))).size + (openVisit ? 1 : 0);

  const history = state.pays
    .filter((pay) => pay.sid === s.id)
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  const totalPaid = history.reduce((sum, pay) => sum + pay.amt, 0);

  const loginWhatsAppUrl = `https://wa.me/91${s.phone}?text=${encodeURIComponent(
    buildFormattedLoginText(s, p.name, window.location.origin, activeTenant)
  )}`;

  const handleNativeShare = async (pay) => {
    const payPlan = state.plans.find((pl) => pl.name === pay.plan) || p;
    const receiptText = buildFormattedReceiptEmail(pay, s, activeTenant);

    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
      downloadReceiptPdf(pay, s, payPlan, activeTenant);
      showToast('Device share not supported in this browser — PDF downloaded');
      return;
    }

    try {
      const pdfFile = getReceiptPdfFile(pay, s, payPlan, activeTenant);
      if (navigator.canShare && navigator.canShare({ files: [pdfFile] })) {
        await navigator.share({
          title: `${activeTenant?.name || 'Library'} Receipt #${pay.id}`,
          text: receiptText,
          files: [pdfFile],
        });
      } else {
        await navigator.share({
          title: `${activeTenant?.name || 'Library'} Receipt #${pay.id}`,
          text: receiptText,
        });
      }
    } catch (err) {
      if (err?.name === 'AbortError') return;
      try {
        await navigator.share({
          title: `${activeTenant?.name || 'Library'} Receipt #${pay.id}`,
          text: receiptText,
        });
      } catch (err2) {
        if (err2?.name !== 'AbortError') {
          downloadReceiptPdf(pay, s, payPlan, activeTenant);
          showToast('Could not open device share — PDF downloaded');
        }
      }
    }
  };

  return (
    <>
      <div style={{ marginBottom: '12px' }}>
        <button type="button" className="b s sm" onClick={() => setView('stu')}>
          ← Back to Students
        </button>
      </div>

      <div className="card sp-banner">
        <div className="sp-banner-left">
          <Avatar person={s} large={true} />
          <div>
            <div className="row" style={{ gap: '10px' }}>
              <h2 style={{ margin: 0, fontSize: '22px', fontFamily: "'Outfit', 'Plus Jakarta Sans', sans-serif" }}>
                {s.name}
              </h2>
              <span className={`tag ${st[1]}`}>{st[0]}</span>
              {openVisit && (
                <span className="tag gn">Inside · Seat {openVisit.seat}</span>
              )}
            </div>
            <div className="sp-banner-sub">
              <span>{s.uid}</span>
              <span>·</span>
              <span>{s.phone}</span>
              <span>·</span>
              <span>Joined {s.start}</span>
            </div>
          </div>
        </div>

        <div className="row">
          <a
            className="b s"
            target="_blank"
            rel="noreferrer"
            href={loginWhatsAppUrl}
          >
            Send Login Info (WhatsApp)
          </a>
          <button
            type="button"
            className="b s"
            onClick={() => openAddonModal(s.id)}
          >
            + Add Facility
          </button>
          <button
            type="button"
            className="b"
            onClick={() => renewStudent(s.id)}
          >
            Renew Plan
          </button>
        </div>
      </div>

      <div className="sp-grid">
        <div className="card sp-card">
          <div className="card-head">
            <h2>Membership Plan</h2>
            <span className="count-pill">{formatDuration(p.days)}</span>
          </div>

          <div className="sp-plan-hero">
            <div>
              <div className="sp-plan-name">{p.name}</div>
              <div className="sp-plan-slot">
                <NavIcon name="clock" style={{ width: '14px', height: '14px' }} />
                <span>{slotShort}</span>
              </div>
            </div>
            <div className="sp-plan-price">
              <b>{inr(p.price)}</b>
              <small>{d >= 0 ? `${d} days left` : `${Math.abs(d)}d overdue`}</small>
            </div>
          </div>

          <div style={{ margin: '4px 0 14px' }}>
            <div className="row" style={{ justifyContent: 'space-between', fontSize: '12px', marginBottom: '6px' }}>
              <span style={{ color: 'var(--mu)' }}>Start: {s.start}</span>
              <span style={{ fontWeight: 700 }}>Expires: {s.end}</span>
            </div>
            <div className="pg">
              <div style={{ width: `${pct}%`, background: barCol }} />
            </div>
          </div>

          <div className="sp-mini-stats">
            <div>
              <span>Seat Mode</span>
              <b>{openVisit ? openVisit.seat : s.seat || 'Open QR'}</b>
            </div>
            <div>
              <span>This Month</span>
              <b>{monthDays}d · {monthHours.toFixed(1)}h</b>
            </div>
            <div>
              <span>Total Paid</span>
              <b>{inr(totalPaid)}</b>
            </div>
          </div>
        </div>

        <div className="card sp-card">
          <div className="card-head">
            <h2>Personal & ID Details</h2>
            <UserIcon />
          </div>

          <div className="sp-info-list">
            <div className="sp-info-row">
              <span>Email</span>
              <b>{s.email || '-'}</b>
            </div>
            <div className="sp-info-row">
              <span>Phone</span>
              <b>{s.phone}</b>
            </div>
            <div className="sp-info-row">
              <span>ID Proof</span>
              <b>{s.idProof || '-'}</b>
            </div>
            <div className="sp-info-row">
              <span>Address</span>
              <b>{s.addr || '-'}</b>
            </div>
          </div>
        </div>

        <div className="card sp-card">
          <div className="card-head">
            <h2>Portal Credentials</h2>
            <LockIcon />
          </div>

          <div className="sp-cred-box">
            <div className="sp-cred-row">
              <span>Student ID</span>
              <b>{s.uid}</b>
            </div>
            <div className="sp-cred-row">
              <span>Mobile Login</span>
              <b>{s.phone}</b>
            </div>
            <div className="sp-cred-row">
              <span>Password</span>
              <b>
                {s.pw && !String(s.pw).startsWith('scrypt$')
                  ? s.pw
                  : '•••••••• (Encrypted)'}
              </b>
            </div>
          </div>

          {!editingPw ? (
            <button
              type="button"
              className="b s sm"
              style={{ marginTop: '12px', width: '100%' }}
              onClick={() => {
                setNextStuPw('');
                setEditingPw(true);
              }}
            >
              Change Student Password
            </button>
          ) : (
            <form
              style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}
              onSubmit={(e) => {
                e.preventDefault();
                if (updateStudentPassword(s.id, nextStuPw)) {
                  setEditingPw(false);
                  setNextStuPw('');
                }
              }}
            >
              <input
                type="text"
                placeholder="Enter new password (min 4 chars)"
                value={nextStuPw}
                onChange={(e) => setNextStuPw(e.target.value)}
              />
              <div className="row" style={{ gap: '8px' }}>
                <button type="submit" className="b sm" style={{ flex: 1 }}>
                  Save Password
                </button>
                <button
                  type="button"
                  className="b s sm"
                  onClick={() => {
                    setEditingPw(false);
                    setNextStuPw('');
                  }}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h2>Extra Plans & Facilities</h2>
          <span className="count-pill">{s.addons.length}</span>
        </div>

        {s.addons.length > 0 ? (
          <div className="fac-grid">
            {s.addons.map((a, idx) => {
              const ap = getPlan(state.plans, a.plan);
              const active = isAddonActive(a);
              return (
                <div className="fac-card" key={idx}>
                  <div className="fac-info">
                    <div className="row" style={{ gap: '8px' }}>
                      <b className="fac-title">
                        {ap?.name || 'Facility'}
                        {a.unit ? ` #${a.unit}` : ''}
                      </b>
                      <span className={`tag ${active ? 'gn' : 'rd'}`}>
                        {active ? 'Active' : 'Expired'}
                      </span>
                    </div>
                    <div className="fac-sub">
                      {a.oneTime || !a.end
                        ? 'One-time (No expiry)'
                        : `Valid till ${a.end}`}
                    </div>
                  </div>
                  {ap && (
                    <div className="fac-price">
                      <b>{inr(ap.price)}</b>
                      <small>{formatDuration(ap.days)}</small>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="empty">No extra facility plans purchased yet.</div>
        )}
      </div>

      <div className="card">
        <div className="card-head">
          <div>
            <h2 style={{ margin: 0 }}>Plan & Payment History ({history.length})</h2>
            <div style={{ color: 'var(--mu)', fontSize: '12px', marginTop: '2px' }}>
              Share receipts via WhatsApp, social media, Email or PDF
            </div>
          </div>
          <span className="count-pill">Total {inr(totalPaid)}</span>
        </div>

        {history.length > 0 ? (
          <div className="tw">
            <table>
              <thead>
                <tr>
                  <th>Receipt</th>
                  <th>Date</th>
                  <th>Plan / Facility</th>
                  <th>Mode</th>
                  <th>Amount</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {history.map((pay) => (
                  <tr key={pay.id}>
                    <td>
                      <span className="count-pill">#{pay.id}</span>
                    </td>
                    <td>{pay.date}</td>
                    <td>
                      <b>{pay.plan}</b>
                    </td>
                    <td>
                      <span className={`tag ${pay.mode === 'UPI' ? 'gn' : 'am'}`}>
                        {pay.mode}
                      </span>
                    </td>
                    <td>
                      <b>{inr(pay.amt)}</b>
                    </td>
                    <td>
                      <div
                        className="row"
                        style={{ flexWrap: 'nowrap', justifyContent: 'flex-end' }}
                      >
                        <button
                          type="button"
                          className="b sm"
                          onClick={() => handleNativeShare(pay)}
                        >
                          <ShareIcon /> Share
                        </button>
                        <button
                          type="button"
                          className="b s sm"
                          onClick={() => openReceipt(pay.id)}
                        >
                          View
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">No payment history yet.</div>
        )}
      </div>
    </>
  );
}
