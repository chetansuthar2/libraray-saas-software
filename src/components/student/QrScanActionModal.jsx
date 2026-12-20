import React from 'react';
import { useLibrary } from '../../context/LibraryContext';
import {
  SH,
  W,
  curW,
  getPlan,
  getShiftFromTimeSlot,
  isActive,
  parseQrPayload,
  tm,
} from '../../utils/library';
import { AlertIcon, CheckIcon, LogoutIcon, NavIcon } from '../common/Icons';

export function QrScanActionModal() {
  const {
    state,
    activeTenant,
    currentStudent: s,
    pendingQr,
    clearPendingQr,
    qrResultPopup,
    setQrResultPopup,
    scanQrCheckInOut,
  } = useLibrary();

  if (!s) return null;

  const plan = getPlan(state.plans, s.plan);
  const sh = SH[getShiftFromTimeSlot(s.timeSlot, plan?.shift || 'full')];
  const planTime = s.timeSlot || `${sh.n} (${sh.s}:00 – ${sh.e}:00)`;

  if (qrResultPopup) {
    return (
      <div
        id="md"
        onClick={(e) => {
          if (e.target.id === 'md') setQrResultPopup(null);
        }}
      >
        <div className="mb scan-pop">
          <div className="scan-pop-top">
            <div className={`scan-pop-ic ${qrResultPopup.action === 'out' ? 'is-exit' : ''}`}>
              {qrResultPopup.action === 'out' ? <LogoutIcon /> : <CheckIcon />}
            </div>
            <h2>{qrResultPopup.action === 'out' ? 'Exit Saved' : 'Entry Saved'}</h2>
            <p>
              {qrResultPopup.action === 'out'
                ? 'Your study hall check-out has been recorded'
                : 'Your study hall check-in has been recorded'}
            </p>
          </div>

          <div className="scan-pop-seat">
            <span>Seat Number</span>
            <b>{qrResultPopup.seat}</b>
          </div>

          <div className="scan-pop-details">
            <div className="kv">
              <span>Student Name</span>
              <b className="t">{s.name}</b>
            </div>
            <div className="kv">
              <span>Plan</span>
              <b className="t">{plan?.name || '-'}</b>
            </div>
            <div className="kv">
              <span>Plan Time</span>
              <b className="t">{planTime}</b>
            </div>
            <div className="kv">
              <span>{qrResultPopup.action === 'out' ? 'Exit Time' : 'Entry Time'}</span>
              <b className="t">{tm(qrResultPopup.timestamp || Date.now())}</b>
            </div>
          </div>

          <button
            type="button"
            className="b"
            style={{ width: '100%', height: '44px' }}
            onClick={() => setQrResultPopup(null)}
          >
            Done
          </button>
        </div>
      </div>
    );
  }

  if (!pendingQr) return null;

  const parsed = parseQrPayload(pendingQr);
  const open = state.att.find((x) => x.sid === s.id && !x.out);

  let errorMsg = '';
  let targetSeat = open?.seat || s.seat || state.seats[0] || '';

  if (!parsed) {
    errorMsg = 'Invalid QR code. Please scan a valid Seat QR code.';
  } else if (parsed.tenantId && activeTenant?.id && parsed.tenantId !== activeTenant.id) {
    errorMsg = 'This QR code belongs to a different library.';
  } else if (parsed.type === 'seat') {
    if (parsed.secret !== state.qrSecret) {
      errorMsg = 'Old or invalid seat QR code. Please scan the latest QR on the desk.';
    } else if (!state.seats.includes(parsed.seat)) {
      errorMsg = `Seat ${parsed.seat} does not exist in this library.`;
    } else {
      targetSeat = parsed.seat;
    }
  } else if (parsed.type === 'desk') {
    if (parsed.code !== W(curW()) && parsed.code !== W(curW() - 1)) {
      errorMsg = 'Wrong or expired desk code. Please scan again.';
    }
  }

  const isExitMode = Boolean(open);
  if (!errorMsg && !isExitMode) {
    if (!isActive(s)) {
      errorMsg = `Your plan expired on ${s.end}. Please contact the admin to renew.`;
    } else if (state.att.some((x) => !x.out && x.seat === targetSeat)) {
      errorMsg = `Seat ${targetSeat} is currently occupied by another student.`;
    }
  }

  const handleAction = () => {
    const mode = isExitMode ? 'out' : 'in';
    const res = scanQrCheckInOut(pendingQr, mode, targetSeat);
    clearPendingQr();
    if (res?.ok) {
      setQrResultPopup(res);
    }
  };

  if (errorMsg) {
    return (
      <div
        id="md"
        onClick={(e) => {
          if (e.target.id === 'md') clearPendingQr();
        }}
      >
        <div className="mb scan-pop">
          <div className="scan-pop-top">
            <div className="scan-pop-ic is-err">
              <AlertIcon />
            </div>
            <h2>Cannot Proceed</h2>
            <p>{errorMsg}</p>
          </div>

          <button
            type="button"
            className="b s"
            style={{ width: '100%', height: '44px' }}
            onClick={clearPendingQr}
          >
            Close
          </button>
        </div>
      </div>
    );
  }

  const displaySeat = isExitMode ? open.seat : targetSeat;
  const scannedDifferentSeat = isExitMode && parsed?.type === 'seat' && open.seat !== targetSeat;

  return (
    <div
      id="md"
      onClick={(e) => {
        if (e.target.id === 'md') clearPendingQr();
      }}
    >
      <div className="mb scan-pop">
        <div className="scan-pop-top">
          <div className={`scan-pop-ic ${isExitMode ? 'is-exit' : ''}`}>
            {isExitMode ? <LogoutIcon /> : <NavIcon name="scan" />}
          </div>
          <h2>{isExitMode ? 'Confirm Seat Exit' : 'Confirm Seat Entry'}</h2>
          <p>
            {isExitMode
              ? scannedDifferentSeat
                ? `You are currently checked in on Seat ${open.seat}. Tap Exit below to check out.`
                : 'You are currently inside on this seat. Tap Exit to check out.'
              : 'Tap the Entry button below to mark your attendance'}
          </p>
        </div>

        <div className="scan-pop-seat">
          <span>{isExitMode ? 'Checked-in Seat' : 'Scanned Seat'}</span>
          <b>{displaySeat}</b>
        </div>

        {!isExitMode && s.seat && targetSeat !== s.seat && (
          <div className="al am" style={{ textAlign: 'left', marginBottom: '12px' }}>
            Assigned seat is <b>{s.seat}</b>. Entry on <b>{targetSeat}</b> will be notified to admin.
          </div>
        )}

        <div className="scan-pop-details">
          <div className="kv">
            <span>Student</span>
            <b className="t">{s.name}</b>
          </div>
          <div className="kv">
            <span>Plan</span>
            <b className="t">{plan?.name || '-'}</b>
          </div>
          {isExitMode ? (
            <>
              <div className="kv">
                <span>Entry Time</span>
                <b className="t">{tm(open.in)}</b>
              </div>
              <div className="kv">
                <span>Exit Time</span>
                <b className="t">{tm(Date.now())}</b>
              </div>
            </>
          ) : (
            <>
              <div className="kv">
                <span>Plan Time</span>
                <b className="t">{planTime}</b>
              </div>
              <div className="kv">
                <span>Entry Time</span>
                <b className="t">{tm(Date.now())}</b>
              </div>
            </>
          )}
        </div>

        <div className="scan-pop-actions">
          <button
            type="button"
            className={`b scan-action-btn ${isExitMode ? 'is-exit' : 'is-entry'}`}
            onClick={handleAction}
          >
            {isExitMode ? `Exit · Seat ${open.seat}` : `Entry · Seat ${targetSeat}`}
          </button>
          <button
            type="button"
            className="b s"
            style={{ width: '100%', height: '40px' }}
            onClick={clearPendingQr}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
