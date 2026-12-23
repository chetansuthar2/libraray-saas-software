import React, { useState } from 'react';
import { useLibrary } from '../../context/LibraryContext';
import { diffDays, inr } from '../../utils/library';
import { changeOwnPasswordOnServer } from '../../utils/dbSync';
import { getSaasPlan, getTenantStatusMeta } from '../../utils/saas';
import { NavIcon } from '../common/Icons';

function EditPencilIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
    </svg>
  );
}

function EyeIcon({ off }) {
  if (off) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M17.94 17.94A10.1 10.1 0 0 1 12 20c-6 0-10-8-10-8a18.5 18.5 0 0 1 5.06-5.94" />
        <path d="M9.9 4.24A9.2 9.2 0 0 1 12 4c6 0 10 8 10 8a18.5 18.5 0 0 1-2.16 3.19" />
        <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
        <path d="M3 3l18 18" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 12s3.8-7 10-7 10 7 10 7-3.8 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function getInitials(name = 'AD') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return String(parts[0] || 'AD').slice(0, 2).toUpperCase();
}

export function AdminProfileView() {
  const { state, saasRegistry, activeTenant, updateTenant, showToast } = useLibrary();

  const savedOwner = activeTenant?.ownerName || 'Library Owner';
  const savedLibName = activeTenant?.name || 'Library ERP';
  const savedPhone = activeTenant?.phone || '';
  const savedCity = activeTenant?.city || '';
  const savedEmail = activeTenant?.email || '';
  const savedUsername = activeTenant?.adminUsername || 'admin';
  const savedPw = activeTenant?.adminPw || state.adminPw || 'admin123';

  const [isEditing, setIsEditing] = useState(false);

  const [ownerName, setOwnerName] = useState(savedOwner);
  const [libName, setLibName] = useState(savedLibName);
  const [phone, setPhone] = useState(savedPhone);
  const [city, setCity] = useState(savedCity);
  const [email, setEmail] = useState(savedEmail);
  const [username, setUsername] = useState(savedUsername);

  // Separate Change Password form state
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);

  if (!activeTenant) return null;

  const plan = getSaasPlan(saasRegistry.saasPlans, activeTenant.planId);
  const [statusLabel, statusTone] = getTenantStatusMeta(activeTenant);
  const daysLeft = activeTenant.expiresAt ? diffDays(activeTenant.expiresAt) : null;
  const seatsUsed = state.seats?.length || 0;
  const studentsUsed = state.students?.length || 0;
  const maxSeats = activeTenant.maxSeats ?? plan.maxSeats ?? 40;
  const maxStudents = activeTenant.maxStudents ?? plan.maxStudents ?? 100;
  const platformName = saasRegistry.platformName || 'Library ERP';
  const supportPhone = saasRegistry.supportPhone || '';

  const startEdit = () => {
    setOwnerName(savedOwner);
    setLibName(savedLibName);
    setPhone(savedPhone);
    setCity(savedCity);
    setEmail(savedEmail);
    setUsername(savedUsername);
    setIsEditing(true);
  };

  const cancelEdit = () => {
    setIsEditing(false);
  };

  const handleSave = (e) => {
    e.preventDefault();
    const cleanName = libName.trim();
    const cleanOwner = ownerName.trim();
    const cleanUser = username.trim().toLowerCase();
    if (!cleanName) {
      showToast('Enter library name');
      return;
    }
    if (!cleanOwner) {
      showToast('Enter owner / admin name');
      return;
    }
    if (cleanUser.length < 3) {
      showToast('Username must be at least 3 characters');
      return;
    }
    const ok = updateTenant(activeTenant.id, {
      name: cleanName,
      ownerName: cleanOwner,
      phone: phone.trim(),
      city: city.trim(),
      email: email.trim(),
      adminUsername: cleanUser,
    });
    if (ok) {
      setIsEditing(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (!currentPw) {
      showToast('Enter your current password');
      return;
    }
    const cleanNew = newPw.trim();
    if (cleanNew.length < 4) {
      showToast('New password must be at least 4 characters');
      return;
    }
    if (cleanNew !== confirmPw.trim()) {
      showToast('New password and confirm password do not match');
      return;
    }
    const res = await changeOwnPasswordOnServer(currentPw, cleanNew);
    if (!res.offline) {
      if (!res.ok) {
        showToast(res.error || 'Current password is incorrect');
        return;
      }
      setCurrentPw('');
      setNewPw('');
      setConfirmPw('');
      setShowCurrentPw(false);
      setShowNewPw(false);
      setShowConfirmPw(false);
      showToast('Password changed successfully');
      return;
    }
    if (currentPw !== savedPw) {
      showToast('Current password is incorrect');
      return;
    }
    const ok = updateTenant(activeTenant.id, { adminPw: cleanNew });
    if (ok) {
      setCurrentPw('');
      setNewPw('');
      setConfirmPw('');
      setShowCurrentPw(false);
      setShowNewPw(false);
      setShowConfirmPw(false);
      showToast('Password changed successfully');
    }
  };

  return (
    <div className="sap-wrap">
      {/* Top Profile Banner */}
      <div className="sap-hero">
        <div className="sap-identity">
          <div className="sap-avatar">
            <span>{getInitials(savedOwner)}</span>
            <i className="sap-crown" aria-hidden="true">
              <NavIcon name="shield" />
            </i>
          </div>

          <div className="sap-id-text">
            <div className="sap-name-row">
              <h2>{savedOwner}</h2>
              <span className="sap-role-pill">Library Admin</span>
            </div>
            <p>
              {savedLibName} · @{savedUsername}
              {savedCity ? ` · ${savedCity}` : ''}
            </p>
          </div>
        </div>

        <div className="sap-hero-actions">
          {!isEditing ? (
            <button type="button" className="sap-edit-btn" onClick={startEdit}>
              <EditPencilIcon />
              <span>Edit Profile</span>
            </button>
          ) : (
            <span className="sap-editing-badge">Editing Mode</span>
          )}
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="sap-grid">
        {/* Left: Library & Admin Details */}
        <div className="card sap-card">
          <div className="sap-card-head">
            <div>
              <h3>Library &amp; Account Details</h3>
              <p>
                {isEditing
                  ? 'Update your details below. Receipts & student emails update automatically.'
                  : 'Your saved library profile, receipt branding, and admin login credentials.'}
              </p>
            </div>
            {!isEditing && (
              <button type="button" className="b s sm sap-inline-edit" onClick={startEdit}>
                <EditPencilIcon />
                <span>Edit</span>
              </button>
            )}
          </div>

          {!isEditing ? (
            <div className="sap-info-grid">
              <div className="sap-info-item">
                <span>Owner / Admin Name</span>
                <strong>{savedOwner}</strong>
              </div>
              <div className="sap-info-item">
                <span>Library Name</span>
                <strong>{savedLibName}</strong>
              </div>
              <div className="sap-info-item">
                <span>Mobile / WhatsApp</span>
                <strong>{savedPhone || 'Not set'}</strong>
              </div>
              <div className="sap-info-item">
                <span>City</span>
                <strong>{savedCity || 'Not set'}</strong>
              </div>
              <div className="sap-info-item">
                <span>Contact Email</span>
                <strong>{savedEmail || 'Not added yet'}</strong>
              </div>
              <div className="sap-info-item">
                <span>Student ID Prefix</span>
                <code className="saas-code">{activeTenant.studentPrefix || 'LIB'}</code>
              </div>
              <div className="sap-info-item" style={{ gridColumn: '1 / -1' }}>
                <span>Admin Username</span>
                <code className="saas-code">{savedUsername}</code>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSave} className="sap-form">
              <div className="sap-form-grid">
                <label className="sap-field">
                  <span>Owner / Admin Name</span>
                  <input
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="e.g. Rajesh Verma"
                  />
                </label>
                <label className="sap-field">
                  <span>Library Name</span>
                  <input
                    value={libName}
                    onChange={(e) => setLibName(e.target.value)}
                    placeholder="e.g. Central Study Library"
                  />
                </label>
                <label className="sap-field">
                  <span>Mobile / WhatsApp</span>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="10-digit mobile"
                  />
                </label>
                <label className="sap-field">
                  <span>City</span>
                  <input
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Ahmedabad"
                  />
                </label>
                <label className="sap-field">
                  <span>Contact Email</span>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="owner@yourlibrary.in"
                  />
                </label>
                <label className="sap-field">
                  <span>Admin Username</span>
                  <input
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="admin"
                  />
                </label>
              </div>

              <div className="sap-form-actions">
                <button type="button" className="b s" onClick={cancelEdit}>
                  Cancel
                </button>
                <button type="submit" className="b">
                  Save Changes
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Right: Current Subscription Plan */}
        <div className="card sap-card sap-side-card">
          <div className="sap-card-head">
            <div>
              <h3>Your Plan</h3>
              <p>Active {platformName} subscription details.</p>
            </div>
            <span className={`tag ${statusTone}`}>{statusLabel}</span>
          </div>

          <div className="adm-plan-box">
            <div className="adm-plan-top">
              <b>{plan.name}</b>
              <strong>{inr(activeTenant.monthlyFee ?? plan.price ?? 0)}</strong>
            </div>
            <div className="adm-plan-rows">
              <div>
                <span>Seats used</span>
                <b>{seatsUsed} / {maxSeats}</b>
              </div>
              <div>
                <span>Students</span>
                <b>{studentsUsed} / {maxStudents}</b>
              </div>
              <div>
                <span>Expiry date</span>
                <b className={daysLeft !== null && daysLeft <= 7 ? 'adm-exp-warn' : ''}>
                  {activeTenant.expiresAt || '-'}
                  {daysLeft !== null ? ` (${daysLeft < 0 ? `${Math.abs(daysLeft)}d overdue` : `${daysLeft}d left`})` : ''}
                </b>
              </div>
            </div>
          </div>

          <div className="sap-note">
            <NavIcon name="shield" />
            <span>
              Your Library Name &amp; Owner Name appear automatically on PDF receipts and student welcome emails.
              {supportPhone ? (
                <>
                  {' '}Support: <b>{supportPhone}</b>
                </>
              ) : null}
            </span>
          </div>
        </div>
      </div>

      {/* Dedicated Change Password Card */}
      <div className="card sap-card smtp-card">
        <div className="sap-card-head">
          <div>
            <h3>Change Password</h3>
            <p>Keep your admin account secure by updating your password here.</p>
          </div>
        </div>

        <form onSubmit={handleChangePassword} className="sap-form">
          <div className="smtp-grid">
            <label className="sap-field">
              <span>Current Password</span>
              <div className="sap-pw-input">
                <input
                  type={showCurrentPw ? 'text' : 'password'}
                  value={currentPw}
                  onChange={(e) => setCurrentPw(e.target.value)}
                  placeholder="Enter current password"
                />
                <button
                  type="button"
                  className="sap-eye-btn inside"
                  onClick={() => setShowCurrentPw((v) => !v)}
                  aria-label={showCurrentPw ? 'Hide current password' : 'Show current password'}
                >
                  <EyeIcon off={showCurrentPw} />
                </button>
              </div>
            </label>

            <label className="sap-field">
              <span>New Password</span>
              <div className="sap-pw-input">
                <input
                  type={showNewPw ? 'text' : 'password'}
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                  placeholder="Minimum 4 characters"
                />
                <button
                  type="button"
                  className="sap-eye-btn inside"
                  onClick={() => setShowNewPw((v) => !v)}
                  aria-label={showNewPw ? 'Hide new password' : 'Show new password'}
                >
                  <EyeIcon off={showNewPw} />
                </button>
              </div>
            </label>

            <label className="sap-field">
              <span>Confirm New Password</span>
              <div className="sap-pw-input">
                <input
                  type={showConfirmPw ? 'text' : 'password'}
                  value={confirmPw}
                  onChange={(e) => setConfirmPw(e.target.value)}
                  placeholder="Re-enter new password"
                />
                <button
                  type="button"
                  className="sap-eye-btn inside"
                  onClick={() => setShowConfirmPw((v) => !v)}
                  aria-label={showConfirmPw ? 'Hide confirm password' : 'Show confirm password'}
                >
                  <EyeIcon off={showConfirmPw} />
                </button>
              </div>
            </label>
          </div>

          <div className="sap-form-actions">
            <button type="submit" className="b">
              Update Password
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
