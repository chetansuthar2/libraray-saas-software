import React, { useState } from 'react';
import { useLibrary } from '../../context/LibraryContext';
import { inr, rp } from '../../utils/library';
import { buildTenantCredentialsText, getSaasPlan, makePrefix } from '../../utils/saas';

function TenantFormModal({ editTenantId }) {
  const { saasRegistry, createTenant, updateTenant, closeSaasModal, openSaasModal } = useLibrary();
  const existing = editTenantId
    ? saasRegistry.tenants.find((t) => t.id === editTenantId)
    : null;
  const firstPlan = saasRegistry.saasPlans[0];

  const [name, setName] = useState(existing?.name || '');
  const [ownerName, setOwnerName] = useState(existing?.ownerName || '');
  const [phone, setPhone] = useState(existing?.phone || '');
  const [email, setEmail] = useState(existing?.email || '');
  const [city, setCity] = useState(existing?.city || '');
  const [adminUsername, setAdminUsername] = useState(existing?.adminUsername || '');
  const [adminPw, setAdminPw] = useState(existing ? '' : rp());
  const [studentPrefix, setStudentPrefix] = useState(existing?.studentPrefix || '');
  const [planId, setPlanId] = useState(existing?.planId || firstPlan?.id || 'starter');
  const [status, setStatus] = useState(existing?.status || 'active');
  const [days, setDays] = useState('30');
  const [seatCount, setSeatCount] = useState('24');
  const [monthlyFee, setMonthlyFee] = useState(String(existing?.monthlyFee ?? firstPlan?.price ?? 499));
  const [maxSeats, setMaxSeats] = useState(String(existing?.maxSeats ?? firstPlan?.maxSeats ?? 40));
  const [maxStudents, setMaxStudents] = useState(String(existing?.maxStudents ?? firstPlan?.maxStudents ?? 100));
  const [recordPayment, setRecordPayment] = useState(true);
  const [payMode, setPayMode] = useState('UPI');
  const [notes, setNotes] = useState(existing?.notes || '');

  const selectedPlanObj = getSaasPlan(saasRegistry.saasPlans, planId);
  const isCustomPlan = Boolean(selectedPlanObj?.isCustom || selectedPlanObj?.id === 'custom');

  const handlePlanChange = (nextPlanId) => {
    setPlanId(nextPlanId);
    const p = getSaasPlan(saasRegistry.saasPlans, nextPlanId);
    setMonthlyFee(String(p.price || (p.isCustom || p.id === 'custom' ? 1200 : 499)));
    setMaxSeats(String(p.maxSeats));
    setMaxStudents(String(p.maxStudents));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (existing) {
      const ok = updateTenant(existing.id, {
        name: name.trim() || existing.name,
        ownerName: ownerName.trim(),
        phone: phone.trim(),
        email: email.trim(),
        city: city.trim(),
        adminUsername,
        adminPw: adminPw.trim() || existing.adminPw,
        studentPrefix: studentPrefix || makePrefix(name || existing.name),
        planId,
        monthlyFee: Number(monthlyFee) || 0,
        maxSeats: Number(maxSeats) || 40,
        maxStudents: Number(maxStudents) || 100,
        status,
        notes,
      });
      if (ok) closeSaasModal();
      return;
    }

    const created = createTenant({
      name,
      ownerName,
      phone,
      email,
      city,
      adminUsername,
      adminPw,
      studentPrefix: studentPrefix || makePrefix(name),
      planId,
      monthlyFee: isCustomPlan ? Number(monthlyFee) || 0 : undefined,
      maxSeats: isCustomPlan ? Number(maxSeats) || 100 : undefined,
      maxStudents: isCustomPlan ? Number(maxStudents) || 300 : undefined,
      status: 'active',
      days: Number(days) || 30,
      seatCount: Number(seatCount) || 24,
      notes,
      recordPayment,
      payMode,
    });
    if (created) {
      openSaasModal({ type: 'tenantCreds', tenantId: created.id });
    }
  };

  return (
    <form className="mb saas-wide-modal" onSubmit={handleSubmit}>
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: '16px' }}>
        <div>
          <h2 style={{ margin: 0 }}>{existing ? `Edit ${existing.name}` : 'Add New Client Library'}</h2>
          <small className="mu">
            {existing
              ? 'Update library details, login, plan limits, or status.'
              : 'Creates a separate isolated library panel with its own admin & student logins.'}
          </small>
        </div>
        <button type="button" className="b s sm" onClick={closeSaasModal}>
          Close
        </button>
      </div>

      <div className="saas-form-3">
        <label>
          Library Name *
          <input
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (!existing && !studentPrefix) {
                setStudentPrefix(makePrefix(e.target.value));
              }
            }}
            placeholder="e.g. Royal Study Hall"
            required
          />
        </label>
        <label>
          Owner Name
          <input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} placeholder="Owner full name" />
        </label>
        <label>
          Owner Mobile
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="10-digit mobile" />
        </label>

        <label>
          City
          <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Surat" />
        </label>
        <label>
          Email
          <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="owner@library.com" />
        </label>
        <label>
          Student ID Prefix
          <input
            value={studentPrefix}
            onChange={(e) => setStudentPrefix(e.target.value.toUpperCase().slice(0, 4))}
            placeholder="ROY"
          />
        </label>

        <label>
          Admin Username *
          <input
            value={adminUsername}
            onChange={(e) => setAdminUsername(e.target.value)}
            placeholder="e.g. royaladmin"
            required
          />
        </label>
        <label>
          {existing ? 'New Admin Password (optional)' : 'Admin Password *'}
          <input
            value={adminPw}
            onChange={(e) => setAdminPw(e.target.value)}
            placeholder={existing ? 'Leave blank to keep current password' : 'Minimum 4 chars'}
            required={!existing}
          />
        </label>
        <label>
          SaaS Plan
          <select value={planId} onChange={(e) => handlePlanChange(e.target.value)}>
            {saasRegistry.saasPlans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.isCustom || p.id === 'custom'
                  ? `${p.name} (Flexible price & limits)`
                  : `${p.name} (${inr(p.price)} / ${p.days}d)`}
              </option>
            ))}
          </select>
        </label>

        {existing ? (
          <>
            <label>
              Account Status
              <select value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="active">Active</option>
                <option value="suspended">Blocked (Admin only)</option>
              </select>
            </label>
            <label>
              Monthly Fee (₹)
              <input type="number" value={monthlyFee} onChange={(e) => setMonthlyFee(e.target.value)} />
            </label>
            <label>
              Max Seats / Students
              <div className="row" style={{ gap: '8px', flexWrap: 'nowrap' }}>
                <input
                  type="number"
                  value={maxSeats}
                  onChange={(e) => setMaxSeats(e.target.value)}
                  title="Max seats"
                />
                <input
                  type="number"
                  value={maxStudents}
                  onChange={(e) => setMaxStudents(e.target.value)}
                  title="Max students"
                />
              </div>
            </label>
            <label style={{ gridColumn: '1 / -1' }}>
              Notes
              <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional notes about this library" />
            </label>
          </>
        ) : (
          <>
            <label>
              Validity (Days)
              <select value={days} onChange={(e) => setDays(e.target.value)}>
                <option value="30">30 days (1 Month)</option>
                <option value="90">90 days (3 Months)</option>
                <option value="180">180 days (6 Months)</option>
                <option value="365">365 days (1 Year)</option>
              </select>
            </label>
            <label>
              Initial Seats
              <input
                type="number"
                min="1"
                max="250"
                value={seatCount}
                onChange={(e) => setSeatCount(e.target.value)}
              />
            </label>
            <label>
              Notes
              <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional notes" />
            </label>
            {isCustomPlan && (
              <>
                <label>
                  Custom Fee (₹) *
                  <input
                    type="number"
                    min="0"
                    value={monthlyFee}
                    onChange={(e) => setMonthlyFee(e.target.value)}
                    placeholder="e.g. 1500"
                    required
                  />
                </label>
                <label>
                  Custom Max Seats *
                  <input
                    type="number"
                    min="1"
                    max="250"
                    value={maxSeats}
                    onChange={(e) => setMaxSeats(e.target.value)}
                    required
                  />
                </label>
                <label>
                  Custom Max Students *
                  <input
                    type="number"
                    min="1"
                    value={maxStudents}
                    onChange={(e) => setMaxStudents(e.target.value)}
                    required
                  />
                </label>
              </>
            )}
          </>
        )}
      </div>

      <div className="saas-modal-foot">
        <div className="row" style={{ gap: '12px', flexWrap: 'wrap' }}>
          {!existing && (
            <>
              <label style={{ flexDirection: 'row', alignItems: 'center', gap: '8px', cursor: 'pointer', color: 'var(--tx)', fontSize: '13px' }}>
                <input
                  type="checkbox"
                  style={{ width: '16px', height: '16px', margin: 0, accentColor: '#6366f1' }}
                  checked={recordPayment}
                  onChange={(e) => setRecordPayment(e.target.checked)}
                />
                Record onboarding payment ({inr(Number(monthlyFee) || 0)})
              </label>
              {recordPayment && (
                <select style={{ width: '110px', height: '38px' }} value={payMode} onChange={(e) => setPayMode(e.target.value)}>
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                  <option value="Bank">Bank</option>
                </select>
              )}
            </>
          )}
        </div>

        <div className="row" style={{ gap: '10px' }}>
          <button type="submit" className="b">
            {existing ? 'Save Changes' : 'Create Library'}
          </button>
        </div>
      </div>
    </form>
  );
}

function RenewTenantModal({ tenantId }) {
  const { saasRegistry, renewTenant, closeSaasModal } = useLibrary();
  const tenant = saasRegistry.tenants.find((t) => t.id === tenantId);
  const [days, setDays] = useState('30');
  const [amt, setAmt] = useState(String(tenant?.monthlyFee ?? 499));
  const [mode, setMode] = useState('UPI');
  const [note, setNote] = useState('Monthly renewal');

  if (!tenant) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (renewTenant(tenant.id, Number(days) || 30, Number(amt) || 0, mode, note)) {
      closeSaasModal();
    }
  };

  return (
    <form className="mb" onSubmit={handleSubmit} style={{ maxWidth: '440px' }}>
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: '12px' }}>
        <h2 style={{ margin: 0 }}>Renew {tenant.name}</h2>
        <button type="button" className="b s sm" onClick={closeSaasModal}>
          Close
        </button>
      </div>
      <p className="mu" style={{ marginTop: 0, fontSize: '13px' }}>
        Current expiry: <b>{tenant.expiresAt}</b>
      </p>

      <div className="fgm" style={{ gridTemplateColumns: '1fr' }}>
        <label>
          Extend Validity
          <select value={days} onChange={(e) => setDays(e.target.value)}>
            <option value="30">+30 days (1 Month)</option>
            <option value="90">+90 days (3 Months)</option>
            <option value="180">+180 days (6 Months)</option>
            <option value="365">+365 days (1 Year)</option>
          </select>
        </label>
        <label>
          Amount Collected (₹)
          <input type="number" value={amt} onChange={(e) => setAmt(e.target.value)} />
        </label>
        <label>
          Payment Mode
          <select value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="UPI">UPI</option>
            <option value="Cash">Cash</option>
            <option value="Bank">Bank Transfer</option>
          </select>
        </label>
        <label>
          Note
          <input value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
      </div>

      <div className="row" style={{ justifyContent: 'flex-end', gap: '10px', marginTop: '16px' }}>
        <button type="submit" className="b">
          Confirm Renewal
        </button>
      </div>
    </form>
  );
}

function TenantCredsModal({ tenantId }) {
  const {
    saasRegistry,
    impersonateTenant,
    closeSaasModal,
    showToast,
    tenantEmailStatus,
    resendTenantWelcomeEmail,
  } = useLibrary();
  const tenant = saasRegistry.tenants.find((t) => t.id === tenantId);
  if (!tenant) return null;

  const text = buildTenantCredentialsText(tenant, saasRegistry.platformName);
  const emailInfo =
    tenantEmailStatus && tenantEmailStatus.tenantId === tenant.id
      ? tenantEmailStatus
      : null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      showToast('Credentials copied');
    } catch {
      showToast('Select text manually to copy');
    }
  };

  return (
    <div className="mb" style={{ maxWidth: '500px' }}>
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: '12px' }}>
        <h2 style={{ margin: 0 }}>{tenant.name} — Ready!</h2>
        <button type="button" className="b s sm" onClick={closeSaasModal}>
          Close
        </button>
      </div>
      <p className="mu" style={{ marginTop: 0, fontSize: '13px' }}>
        Share these login credentials with the library owner. When they sign in, their isolated library opens automatically.
      </p>
      <pre className="saas-cred-box">{text}</pre>

      {tenant.email && tenant.email.includes('@') && (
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
            {emailInfo?.message || `Ready to email plan, features & credentials to ${tenant.email}`}
          </span>
          {emailInfo?.status !== 'sending' && (
            <button
              type="button"
              className="b s sm"
              onClick={() => resendTenantWelcomeEmail(tenant.id)}
            >
              {emailInfo?.status === 'sent' ? 'Resend' : 'Send Email'}
            </button>
          )}
        </div>
      )}

      <div className="row" style={{ justifyContent: 'flex-end', gap: '8px', flexWrap: 'wrap', marginTop: '14px' }}>
        <button type="button" className="b s" onClick={handleCopy}>
          Copy
        </button>
        {tenant.phone && (
          <a
            className="b s"
            target="_blank"
            rel="noreferrer"
            href={`https://wa.me/91${tenant.phone}?text=${encodeURIComponent(text)}`}
          >
            Send on WhatsApp
          </a>
        )}
        <button
          type="button"
          className="b"
          onClick={() => {
            closeSaasModal();
            impersonateTenant(tenant.id);
          }}
        >
          Open Library Panel
        </button>
      </div>
    </div>
  );
}

function SaasPlanFormModal({ planId }) {
  const { saasRegistry, addSaasPlan, updateSaasPlan, closeSaasModal } = useLibrary();
  const existing = planId ? saasRegistry.saasPlans.find((p) => p.id === planId) : null;

  const [name, setName] = useState(existing?.name || '');
  const [price, setPrice] = useState(String(existing?.price ?? 999));
  const [days, setDays] = useState(String(existing?.days ?? 30));
  const [maxSeats, setMaxSeats] = useState(String(existing?.maxSeats ?? 100));
  const [maxStudents, setMaxStudents] = useState(String(existing?.maxStudents ?? 300));
  const [tagline, setTagline] = useState(existing?.tagline || '');

  const handleSubmit = (e) => {
    e.preventDefault();
    const ok = existing
      ? updateSaasPlan(existing.id, { name, price, days, maxSeats, maxStudents, tagline })
      : addSaasPlan({ name, price, days, maxSeats, maxStudents, tagline });
    if (ok) closeSaasModal();
  };

  return (
    <form className="mb" onSubmit={handleSubmit} style={{ maxWidth: '460px' }}>
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: '12px' }}>
        <h2 style={{ margin: 0 }}>{existing ? `Edit ${existing.name}` : 'New SaaS Plan'}</h2>
        <button type="button" className="b s sm" onClick={closeSaasModal}>
          Close
        </button>
      </div>
      <div className="fgm">
        <label style={{ gridColumn: '1 / -1' }}>
          Plan Name *
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Growth" required />
        </label>
        <label>
          Price (₹)
          <input type="number" value={price} onChange={(e) => setPrice(e.target.value)} required />
        </label>
        <label>
          Duration (Days)
          <input type="number" value={days} onChange={(e) => setDays(e.target.value)} required />
        </label>
        <label>
          Max Seats
          <input type="number" value={maxSeats} onChange={(e) => setMaxSeats(e.target.value)} required />
        </label>
        <label>
          Max Students
          <input type="number" value={maxStudents} onChange={(e) => setMaxStudents(e.target.value)} required />
        </label>
        <label style={{ gridColumn: '1 / -1' }}>
          Short Description
          <input value={tagline} onChange={(e) => setTagline(e.target.value)} placeholder="Best for growing study halls" />
        </label>
      </div>
      <div className="row" style={{ justifyContent: 'flex-end', gap: '10px', marginTop: '16px' }}>
        <button type="submit" className="b">
          {existing ? 'Save Plan' : 'Create Plan'}
        </button>
      </div>
    </form>
  );
}

export function SuperAdminModals() {
  const { saasModal, closeSaasModal } = useLibrary();
  if (!saasModal) return null;

  return (
    <div
      id="md"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeSaasModal();
      }}
    >
      {saasModal.type === 'addTenant' && <TenantFormModal />}
      {saasModal.type === 'editTenant' && <TenantFormModal editTenantId={saasModal.tenantId} />}
      {saasModal.type === 'renewTenant' && <RenewTenantModal tenantId={saasModal.tenantId} />}
      {saasModal.type === 'tenantCreds' && <TenantCredsModal tenantId={saasModal.tenantId} />}
      {saasModal.type === 'addSaasPlan' && <SaasPlanFormModal />}
      {saasModal.type === 'editSaasPlan' && <SaasPlanFormModal planId={saasModal.planId} />}
    </div>
  );
}
