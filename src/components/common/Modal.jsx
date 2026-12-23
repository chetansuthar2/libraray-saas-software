import React, { useState } from 'react';
import { useLibrary } from '../../context/LibraryContext';
import {
  PLAN_DURATIONS,
  addDays,
  defaultTimeSlotForShift,
  formatDuration,
  generateSeats,
  getSeatPlans,
  getSeatRow,
  getPlan,
  today,
  inr,
  rp,
} from '../../utils/library';
import { downloadReceiptPdf } from '../../utils/receiptPdf';
import { DownloadIcon } from './Icons';

function ReceiptModal({ payId, withCreds, plainPw = '' }) {
  const {
    state,
    activeTenant,
    closeModal,
    showToast,
    welcomeEmailStatus,
    resendWelcomeEmail,
  } = useLibrary();
  const pay = state.pays.find((p) => p.id === payId);
  if (!pay) return null;

  const student = state.students.find((q) => q.id === pay.sid) || {};
  const plan = state.plans.find((pl) => pl.name === pay.plan) || getPlan(state.plans, student.plan);
  const libName = activeTenant?.name || 'Library ERP';
  const ownerName = activeTenant?.ownerName || '';
  const libSub = [ownerName ? `Owner: ${ownerName}` : '', activeTenant?.city || '']
    .filter(Boolean)
    .join(' · ') || 'Study Hall & Membership Suite';
  const emailInfo =
    welcomeEmailStatus && welcomeEmailStatus.payId === pay.id
      ? welcomeEmailStatus
      : null;

  const handleDownloadPdf = () => {
    downloadReceiptPdf(pay, student, plan, activeTenant);
    showToast(`Downloaded receipt PDF for ${libName}`);
  };

  return (
    <div className="mb wide">
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: '12px' }}>
        <h2 style={{ margin: 0 }}>
          {withCreds ? 'Account Created & Receipt' : 'Official Payment Receipt'}
        </h2>
        <button type="button" className="b s sm" onClick={closeModal}>
          Close
        </button>
      </div>

      <div className="rcpt-card">
        <div className="rcpt-banner">
          <div>
            <b>{libName}</b>
            <span>{libSub}</span>
          </div>
          <div style={{ textAlign: 'right' }}>
            <small>RECEIPT</small>
            <b>#{pay.id}</b>
          </div>
        </div>

        <div className="rcpt-body">
          <div className="row" style={{ justifyContent: 'space-between', marginBottom: '12px' }}>
            <span className="tag gn">PAID · {pay.mode}</span>
            <span style={{ color: 'var(--mu)', fontSize: '12.5px', fontWeight: 600 }}>
              Date: {pay.date}
            </span>
          </div>

          <div className="rcpt-grid">
            <div>
              <span>Student</span>
              <b>{pay.name}</b>
              <small>{student.uid || '-'} · {pay.phone || '-'}</small>
            </div>
            <div>
              <span>Plan / Item</span>
              <b>{pay.plan}</b>
              <small>{student.timeSlot || '-'}</small>
            </div>
          </div>

          <div className="rcpt-total">
            <span>Total Paid</span>
            <b>{inr(pay.amt)}</b>
          </div>
        </div>
      </div>

      {withCreds && student.uid && (
        <div className="rcpt-creds">
          <div className="rcpt-creds-head">Student Portal Login Credentials</div>
          <div className="rcpt-creds-grid">
            <div>
              <span>Portal</span>
              <b>{window.location.origin}</b>
            </div>
            <div>
              <span>Student ID</span>
              <b>{student.uid}</b>
            </div>
            <div>
              <span>Mobile</span>
              <b>{student.phone}</b>
            </div>
            <div>
              <span>Password</span>
              <b>
                {plainPw ||
                  (student.pw && !String(student.pw).startsWith('scrypt$')
                    ? student.pw
                    : '•••••••• (Encrypted)')}
              </b>
            </div>
          </div>
        </div>
      )}

      {student.email && (emailInfo || withCreds) && (
        <div
          className={`rcpt-mail-bar ${
            emailInfo?.status === 'sent'
              ? 'sent'
              : emailInfo?.status === 'error'
              ? 'err'
              : 'sending'
          }`}
        >
          <span className="rcpt-mail-msg">
            {emailInfo?.message || `Ready to email receipt to ${student.email}`}
          </span>
          {emailInfo?.status !== 'sending' && (
            <button
              type="button"
              className="b s sm"
              onClick={() => resendWelcomeEmail(pay.id)}
            >
              {emailInfo?.status === 'sent' ? 'Resend' : 'Send Email'}
            </button>
          )}
        </div>
      )}

      <div className="rcpt-btn-row">
        <button
          type="button"
          className="b"
          style={{ flex: 1 }}
          onClick={handleDownloadPdf}
        >
          <DownloadIcon /> Download PDF
        </button>
        {student.email && !withCreds && (
          <button
            type="button"
            className="b s"
            disabled={emailInfo?.status === 'sending'}
            onClick={() => resendWelcomeEmail(pay.id)}
          >
            {emailInfo?.status === 'sending' ? 'Sending...' : 'Email Receipt'}
          </button>
        )}
      </div>
    </div>
  );
}

function RegisterStudentModal() {
  const { state, generatedPw, addStudent, closeModal } = useLibrary();
  const allSeatPlans = getSeatPlans(state.plans).filter((p) => p.days > 1);
  const monthlyPlans = allSeatPlans.filter((p) => p.days >= 28 && p.days <= 31);
  const offerPlans = allSeatPlans.filter((p) => !(p.days >= 28 && p.days <= 31));
  const basePlans = monthlyPlans.length > 0 ? monthlyPlans : allSeatPlans;
  const firstPlan = basePlans[0];

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [addr, setAddr] = useState('');
  const [idProof, setIdProof] = useState('');
  const [basePlanId, setBasePlanId] = useState(firstPlan ? String(firstPlan.id) : '');
  const [selectedOfferId, setSelectedOfferId] = useState(''); // '' = regular base monthly plan
  const [startDate, setStartDate] = useState(today());
  const [payMode, setPayMode] = useState('Cash');
  const [password, setPassword] = useState(generatedPw);

  const selectedBasePlan = getPlan(state.plans, basePlanId) || firstPlan;
  const selectedOfferPlan = selectedOfferId
    ? offerPlans.find((p) => String(p.id) === String(selectedOfferId)) || null
    : null;
  const effectivePlan = selectedOfferPlan || selectedBasePlan;
  const totalDays = effectivePlan ? effectivePlan.days : 0;
  const totalAmount = effectivePlan ? effectivePlan.price : 0;
  const validTill =
    startDate && totalDays > 0 ? addDays(startDate, totalDays - 1) : '';
  const timeSlot = defaultTimeSlotForShift(
    selectedBasePlan?.shift || effectivePlan?.shift || 'day'
  );

  const handleSubmit = (e) => {
    e.preventDefault();
    addStudent({
      name,
      phone,
      email,
      addr,
      planId: effectivePlan ? String(effectivePlan.id) : basePlanId,
      timeSlot,
      idProof,
      startDate,
      payMode,
      password,
    });
  };

  return (
    <form className="mb reg-modal" onSubmit={handleSubmit}>
      <div className="reg-head">
        <div>
          <h2>Register New Student</h2>
          <p>Students scan any free seat QR code at the hall for daily check-in.</p>
        </div>
        <button
          type="button"
          className="reg-close-btn"
          onClick={closeModal}
          aria-label="Close"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 6L6 18M6 6l12 12" />
          </svg>
        </button>
      </div>

      <div className="reg-body">
        <div className="reg-sec reg-col-left">
          <div className="reg-sec-title">
            <span className="reg-num">1</span>
            <b>Student Details</b>
          </div>

          <div className="fgm">
            <label>
              Full name
              <input
                placeholder="e.g. Rahul Patel"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label>
              Phone number
              <input
                inputMode="numeric"
                maxLength={10}
                placeholder="10-digit mobile"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </label>
            <label>
              Email
              <input
                type="email"
                placeholder="student@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label>
              ID proof (Aadhaar / ID number)
              <input
                placeholder="e.g. Aadhaar 4215 8903 4821"
                value={idProof}
                onChange={(e) => setIdProof(e.target.value)}
              />
            </label>
            <label className="full">
              Address
              <input
                placeholder="Full residential address"
                value={addr}
                onChange={(e) => setAddr(e.target.value)}
              />
            </label>
          </div>
        </div>

        <div className="reg-col-right">
          <div className="reg-sec">
            <div className="reg-sec-title">
              <span className="reg-num">2</span>
              <b>Membership Plan</b>
            </div>

            <div className="fgm">
              <label>
                Membership plan
                <select
                  value={basePlanId}
                  onChange={(e) => {
                    setBasePlanId(e.target.value);
                    setSelectedOfferId('');
                  }}
                >
                  {basePlans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} · {inr(p.price)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Start date
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </label>
              {offerPlans.length > 0 && (
                <label className="full">
                  Duration / Offer plan
                  <select
                    value={selectedOfferId}
                    onChange={(e) => setSelectedOfferId(e.target.value)}
                  >
                    <option value="">
                      Regular ({formatDuration(selectedBasePlan?.days || 30)} ·{' '}
                      {inr(selectedBasePlan?.price || 0)})
                    </option>
                    {offerPlans.map((op) => (
                      <option key={op.id} value={String(op.id)}>
                        {op.name} · {op.days}d · {inr(op.price)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {effectivePlan && (
                <div className="reg-validity-box full">
                  <span>Validity preview</span>
                  <b>
                    {totalDays} days · Valid till {validTill || '-'}
                  </b>
                </div>
              )}
            </div>
          </div>

          <div className="reg-sec">
            <div className="reg-sec-title">
              <span className="reg-num">3</span>
              <b>Payment &amp; Portal Login</b>
            </div>

            <div className="fgm">
              <div>
                <span className="walk-lbl">Payment mode</span>
                <div className="walk-pay-toggle">
                  {['Cash', 'UPI'].map((m) => (
                    <button
                      key={m}
                      type="button"
                      className={payMode === m ? 'on' : ''}
                      onClick={() => setPayMode(m)}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <label>
                Student app password
                <div className="row" style={{ flexWrap: 'nowrap', gap: '8px' }}>
                  <input
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    className="b s reg-gen-btn"
                    onClick={() => setPassword(rp())}
                  >
                    Generate
                  </button>
                </div>
              </label>
            </div>
          </div>
        </div>
      </div>

      <div className="reg-foot">
        <div className="reg-total">
          <span>
            Plan amount
            {selectedOfferPlan ? ` (${selectedOfferPlan.name})` : ''}
          </span>
          <b>{effectivePlan ? inr(totalAmount) : '₹0'}</b>
        </div>
        <button type="submit" className="b reg-submit-btn">
          Register Student
        </button>
      </div>
    </form>
  );
}

function AddAddonModal({ studentId }) {
  const { state, giveAddon, openPlanModal, closeModal } = useLibrary();
  const student = state.students.find((q) => q.id === studentId);
  const facilities = state.plans.filter((p) => p.type === 'facility');

  const [facId, setFacId] = useState(facilities[0] ? String(facilities[0].id) : '');
  const [mode, setMode] = useState('Cash');

  if (!student) return null;

  const selectedFacility =
    facilities.find((f) => String(f.id) === String(facId)) || facilities[0] || null;

  return (
    <div className="mb">
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: '6px' }}>
        <h2 style={{ margin: 0 }}>Add extra facility</h2>
        <button type="button" className="b s sm" onClick={closeModal}>
          Close
        </button>
      </div>
      <div style={{ color: 'var(--mu)', margin: '0 0 14px', fontSize: '13px' }}>
        Assign a locker or add-on facility for <b>{student.name}</b>
      </div>

      {facilities.length === 0 ? (
        <>
          <div className="empty" style={{ padding: '12px 0' }}>
            No facility plans available yet. Create one in Plans first.
          </div>
          <div className="row" style={{ marginTop: '14px' }}>
            <button type="button" className="b" onClick={openPlanModal}>
              + Create facility plan
            </button>
            <button type="button" className="b s" onClick={closeModal}>
              Cancel
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="fgm" style={{ gridTemplateColumns: '1fr' }}>
            <label>
              Facility plan
              <select
                value={selectedFacility ? String(selectedFacility.id) : ''}
                onChange={(e) => setFacId(e.target.value)}
              >
                {facilities.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} · {inr(f.price)} ({formatDuration(f.days)})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Payment mode
              <select value={mode} onChange={(e) => setMode(e.target.value)}>
                <option value="Cash">Cash</option>
                <option value="UPI">UPI</option>
              </select>
            </label>
          </div>
          <div className="row" style={{ marginTop: '18px' }}>
            <button
              type="button"
              className="b"
              style={{ flex: 1 }}
              onClick={() =>
                selectedFacility && giveAddon(studentId, selectedFacility.id, mode)
              }
            >
              Add &amp; collect {selectedFacility ? inr(selectedFacility.price) : ''}
            </button>
            <button type="button" className="b s" onClick={closeModal}>
              Cancel
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function AddPlanModal() {
  const { addPlan, closeModal } = useLibrary();

  const [type, setType] = useState('seat');
  const [durationKey, setDurationKey] = useState('monthly');
  const [customDays, setCustomDays] = useState('45');
  const [slotMode, setSlotMode] = useState('all');
  const [facilityBilling, setFacilityBilling] = useState('monthly');
  const [name, setName] = useState('');
  const [nameEdited, setNameEdited] = useState(false);
  const [price, setPrice] = useState('');

  const selectedDuration =
    PLAN_DURATIONS.find((d) => d.key === durationKey) || PLAN_DURATIONS[0];

  const facilityDaysMap = {
    monthly: 30,
    quarterly: 90,
    half_yearly: 180,
    yearly: 365,
    onetime: 0,
  };

  const isOneTime = type === 'facility' && facilityBilling === 'onetime';
  const days =
    type === 'facility'
      ? facilityDaysMap[facilityBilling] ?? 30
      : durationKey === 'custom'
        ? Number(customDays) || 0
        : selectedDuration.days;

  const slotLabelMap = {
    all: '',
    full: 'Full Day',
    day: 'Half Day Morning',
    night: 'Half Day Night',
  };

  const suggestedName =
    type === 'facility'
      ? ''
      : [selectedDuration.label, slotLabelMap[slotMode]].filter(Boolean).join(' · ');

  const effectiveName = nameEdited ? name : name || suggestedName;

  const handleTypeSwitch = (nextType) => {
    setType(nextType);
    setName('');
    setNameEdited(false);
  };

  return (
    <div className="mb wide">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h2 style={{ margin: 0 }}>Add plan</h2>
        <button type="button" className="b s sm" onClick={closeModal}>
          Close
        </button>
      </div>
      <div style={{ color: 'var(--mu)', marginTop: '4px' }}>
        Choose Seat membership or Facility add-on first.
      </div>

      <h3 className="sec">Plan type</h3>
      <div className="seg" style={{ margin: 0, width: '100%' }}>
        <button
          type="button"
          className={type === 'seat' ? 'on' : ''}
          style={{ flex: 1 }}
          onClick={() => handleTypeSwitch('seat')}
        >
          Seat membership
        </button>
        <button
          type="button"
          className={type === 'facility' ? 'on' : ''}
          style={{ flex: 1 }}
          onClick={() => handleTypeSwitch('facility')}
        >
          Facility
        </button>
      </div>

      {type === 'seat' ? (
        <>
          <h3 className="sec">Plan duration</h3>
          <div className="dur-grid">
            {PLAN_DURATIONS.map((d) => (
              <button
                key={d.key}
                type="button"
                className={`dur-chip ${durationKey === d.key ? 'on' : ''}`}
                onClick={() => setDurationKey(d.key)}
              >
                <b>{d.label}</b>
                <small>{d.days ? `${d.days} ${d.days === 1 ? 'day' : 'days'}` : 'Custom'}</small>
              </button>
            ))}
          </div>

          <h3 className="sec">Membership details</h3>
          <div className="fgm">
            <label>
              Time slot
              <select value={slotMode} onChange={(e) => setSlotMode(e.target.value)}>
                <option value="all">All slots (Student picks)</option>
                <option value="full">Full day (06:00 – 23:00)</option>
                <option value="day">Half day · Morning (06:00 – 16:00)</option>
                <option value="night">Half day · Night (16:00 – 23:00)</option>
              </select>
            </label>

            <label>
              Price (₹)
              <input
                type="number"
                min="1"
                placeholder="e.g. 2200"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
              />
            </label>

            <label className={durationKey === 'custom' ? '' : 'full'}>
              Plan name
              <input
                placeholder="e.g. 3 Months · Full Day"
                value={effectiveName}
                onChange={(e) => {
                  setNameEdited(true);
                  setName(e.target.value);
                }}
              />
            </label>

            {durationKey === 'custom' && (
              <label>
                Custom days
                <input
                  type="number"
                  min="1"
                  placeholder="e.g. 45"
                  value={customDays}
                  onChange={(e) => setCustomDays(e.target.value)}
                />
              </label>
            )}
          </div>
        </>
      ) : (
        <>
          <h3 className="sec">Facility details</h3>
          <div className="fgm">
            <label className="full">
              Facility name
              <input
                placeholder="e.g. Locker, Wi-Fi, Desk Lamp, Parking"
                value={name}
                onChange={(e) => {
                  setNameEdited(true);
                  setName(e.target.value);
                }}
              />
            </label>

            <label>
              Duration
              <select
                value={facilityBilling}
                onChange={(e) => setFacilityBilling(e.target.value)}
              >
                <option value="monthly">Monthly (30 days)</option>
                <option value="quarterly">3 Months (90 days)</option>
                <option value="half_yearly">6 Months (180 days)</option>
                <option value="yearly">Yearly (365 days)</option>
                <option value="onetime">One-time (No expiry)</option>
              </select>
            </label>

            <label>
              Price (₹)
              <input
                type="number"
                min="1"
                placeholder="e.g. 150"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
              />
            </label>
          </div>
        </>
      )}

      <div className="row" style={{ marginTop: '20px' }}>
        <button
          type="button"
          className="b"
          style={{ flex: 1 }}
          onClick={() =>
            addPlan({
              name: effectiveName,
              type,
              shift: type === 'seat' ? slotMode : '',
              price,
              days,
              isOneTime,
            })
          }
        >
          {type === 'facility' ? 'Add facility' : 'Save plan'}
        </button>
        <button type="button" className="b s" onClick={closeModal}>
          Cancel
        </button>
      </div>
    </div>
  );
}

function SeatLayoutModal() {
  const { state, updateLibrarySeats, closeModal } = useLibrary();

  const currentRows = [...new Set(state.seats.map((q) => getSeatRow(q)))];
  const currentCols = state.seatsPerRow || 6;

  const [rowsInput, setRowsInput] = useState(String(currentRows.length || 4));
  const [colsInput, setColsInput] = useState(String(currentCols));
  const [totalInput, setTotalInput] = useState(String(state.seats.length));

  const parsedRows = Math.max(1, Math.min(26, Number(rowsInput) || 1));
  const parsedCols = Math.max(1, Math.min(15, Number(colsInput) || 1));
  const maxFromGrid = Math.min(250, parsedRows * parsedCols);
  const parsedTotal = Math.max(
    1,
    Math.min(maxFromGrid, Number(totalInput) || maxFromGrid)
  );
  const previewSeats = generateSeats(parsedTotal, parsedCols);

  const handleRowsChange = (val) => {
    setRowsInput(val);
    const r = Math.max(1, Math.min(26, Number(val) || 1));
    const c = Math.max(1, Math.min(15, Number(colsInput) || 1));
    setTotalInput(String(Math.min(250, r * c)));
  };

  const handleColsChange = (val) => {
    setColsInput(val);
    const r = Math.max(1, Math.min(26, Number(rowsInput) || 1));
    const c = Math.max(1, Math.min(15, Number(val) || 1));
    setTotalInput(String(Math.min(250, r * c)));
  };

  const handleSave = (e) => {
    e.preventDefault();
    const ok = updateLibrarySeats(parsedTotal, parsedCols);
    if (ok) closeModal();
  };

  return (
    <form className="mb wide" onSubmit={handleSave}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h2 style={{ margin: 0 }}>Configure Rows &amp; Columns</h2>
        <button type="button" className="b s sm" onClick={closeModal}>
          Close
        </button>
      </div>
      <div style={{ color: 'var(--mu)', marginTop: '4px' }}>
        Set your reading hall rows and columns to auto-generate seats and QR codes.
      </div>

      <h3 className="sec">Hall grid dimensions</h3>
      <div className="fgm" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
        <label>
          Rows (A–Z)
          <input
            type="number"
            min="1"
            max="26"
            value={rowsInput}
            onChange={(e) => handleRowsChange(e.target.value)}
          />
        </label>

        <label>
          Columns (Seats / row)
          <input
            type="number"
            min="1"
            max="15"
            value={colsInput}
            onChange={(e) => handleColsChange(e.target.value)}
          />
        </label>

        <label>
          Total seats (max {maxFromGrid})
          <input
            type="number"
            min="1"
            max={maxFromGrid}
            value={totalInput}
            onChange={(e) => setTotalInput(e.target.value)}
          />
        </label>
      </div>

      <div className="seat-preview-bar" style={{ marginTop: '16px' }}>
        <span>
          Preview: <b>{parsedRows} rows × {parsedCols} columns</b> ={' '}
          <b>{previewSeats.length} seats</b> ({previewSeats[0]} to{' '}
          {previewSeats[previewSeats.length - 1]})
        </span>
      </div>

      <div className="row" style={{ marginTop: '20px' }}>
        <button type="submit" className="b" style={{ flex: 1 }}>
          Save Layout ({previewSeats.length} seats)
        </button>
        <button type="button" className="b s" onClick={closeModal}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function AddRuleModal() {
  const { addReminderRule, closeModal } = useLibrary();

  const [target, setTarget] = useState('student');
  const [timing, setTiming] = useState('before');
  const [days, setDays] = useState('3');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState(
    'Hi {name}, your {plan} plan expires on {end}. Please renew to continue.'
  );

  const handleTargetChange = (nextTarget) => {
    setTarget(nextTarget);
    if (nextTarget === 'admin') {
      setMessage('{name} ({uid}) — {plan} plan expiry update ({end}).');
    } else {
      setMessage(
        'Hi {name}, your {plan} plan expires on {end}. Please renew to continue.'
      );
    }
  };

  const appendPlaceholder = (token) => {
    setMessage((prev) => (prev ? `${prev} ${token}` : token));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    addReminderRule({ title, target, timing, days, message });
  };

  return (
    <form className="mb wide" onSubmit={handleSubmit}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h2 style={{ margin: 0 }}>Create Reminder Rule</h2>
        <button type="button" className="b s sm" onClick={closeModal}>
          Close
        </button>
      </div>
      <div style={{ color: 'var(--mu)', marginTop: '4px' }}>
        Automatically notify students or admin based on plan expiry dates.
      </div>

      <h3 className="sec">Who should receive this notification?</h3>
      <div className="seg" style={{ margin: 0, width: '100%' }}>
        <button
          type="button"
          className={target === 'student' ? 'on' : ''}
          style={{ flex: 1 }}
          onClick={() => handleTargetChange('student')}
        >
          Student Reminder
        </button>
        <button
          type="button"
          className={target === 'admin' ? 'on' : ''}
          style={{ flex: 1 }}
          onClick={() => handleTargetChange('admin')}
        >
          Admin Notification
        </button>
      </div>

      <h3 className="sec">Rule schedule &amp; message</h3>
      <div className="fgm">
        <label className="full">
          Rule name
          <input
            placeholder="e.g. 5 Days Before Renewal Alert"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>

        <label>
          When to trigger
          <select value={timing} onChange={(e) => setTiming(e.target.value)}>
            <option value="before">Before expiry</option>
            <option value="on">On expiry day</option>
            <option value="after">After expiry</option>
          </select>
        </label>

        {timing !== 'on' && (
          <label>
            Days ({timing === 'before' ? 'before' : 'after'} expiry)
            <input
              type="number"
              min="1"
              max="60"
              value={days}
              onChange={(e) => setDays(e.target.value)}
            />
          </label>
        )}

        <label className="full">
          Notification message
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Use {name}, {uid}, {plan}, {end}"
          />
        </label>
      </div>

      <div className="row" style={{ gap: '6px', marginTop: '8px' }}>
        <span style={{ fontSize: '11.5px', color: 'var(--mu)', fontWeight: 600 }}>
          Variables:
        </span>
        {['{name}', '{uid}', '{plan}', '{end}'].map((tok) => (
          <button
            key={tok}
            type="button"
            className="b s sm"
            style={{ height: '26px', fontSize: '11.5px' }}
            onClick={() => appendPlaceholder(tok)}
          >
            {tok}
          </button>
        ))}
      </div>

      <div className="row" style={{ marginTop: '20px' }}>
        <button type="submit" className="b" style={{ flex: 1 }}>
          Save Rule
        </button>
        <button type="button" className="b s" onClick={closeModal}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function AddEnquiryModal() {
  const { state, addEnquiry, closeModal } = useLibrary();
  const seatPlans = getSeatPlans(state.plans);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [interest, setInterest] = useState(
    seatPlans[0]?.name || 'Monthly Membership'
  );
  const [note, setNote] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    addEnquiry({ name, phone, interest, note });
  };

  return (
    <form className="mb" onSubmit={handleSubmit}>
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: '6px' }}>
        <h2 style={{ margin: 0 }}>Add New Follow Up</h2>
        <button type="button" className="b s sm" onClick={closeModal}>
          Close
        </button>
      </div>
      <div style={{ color: 'var(--mu)', fontSize: '13px', marginBottom: '14px' }}>
        Save contact details of a visitor asking about library plans.
      </div>

      <div className="fgm" style={{ gridTemplateColumns: '1fr' }}>
        <label>
          Full name
          <input
            placeholder="e.g. Riya Sharma"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          Mobile number
          <input
            inputMode="numeric"
            maxLength={10}
            placeholder="10-digit mobile"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </label>
        <label>
          Interested in plan
          <select value={interest} onChange={(e) => setInterest(e.target.value)}>
            {seatPlans.map((p) => (
              <option key={p.id} value={p.name}>
                {p.name} · {inr(p.price)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Note (optional)
          <input
            placeholder="e.g. Looking for morning shift from next Monday"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
      </div>

      <div className="row" style={{ marginTop: '18px' }}>
        <button type="submit" className="b" style={{ flex: 1 }}>
          Save Follow Up
        </button>
        <button type="button" className="b s" onClick={closeModal}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export function Modal() {
  const { modal, closeModal } = useLibrary();
  if (!modal) return null;

  return (
    <div
      id="md"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeModal();
      }}
    >
      {modal.type === 'receipt' && (
        <ReceiptModal payId={modal.payId} withCreds={modal.withCreds} plainPw={modal.plainPw} />
      )}
      {modal.type === 'register' && <RegisterStudentModal />}
      {modal.type === 'addon' && <AddAddonModal studentId={modal.studentId} />}
      {modal.type === 'plan' && <AddPlanModal />}
      {modal.type === 'seatLayout' && <SeatLayoutModal />}
      {modal.type === 'rule' && <AddRuleModal />}
      {modal.type === 'enquiry' && <AddEnquiryModal />}
    </div>
  );
}
