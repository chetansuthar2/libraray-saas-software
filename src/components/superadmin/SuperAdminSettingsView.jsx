import React, { useEffect, useState } from 'react';
import { useLibrary } from '../../context/LibraryContext';
import { exportSaasBackup } from '../../utils/saas';
import {
  fetchSmtpConfig,
  saveSmtpConfig,
  sendTestSmtpEmail,
} from '../../utils/emailService';
import { DownloadIcon, NavIcon } from '../common/Icons';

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

function getInitials(name = 'MA') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return String(parts[0] || 'MA').slice(0, 2).toUpperCase();
}

export function SuperAdminSettingsView() {
  const { saasRegistry, updatePlatformSettings, showToast } = useLibrary();

  const savedName = saasRegistry.superAdmin?.name || 'Main Admin';
  const savedEmail = saasRegistry.superAdmin?.email || '';
  const savedPlatform = saasRegistry.platformName || 'Library ERP';
  const savedPhone = saasRegistry.supportPhone || '';
  const savedUsername = saasRegistry.superAdmin?.username || 'superadmin';
  const savedPw = saasRegistry.superAdmin?.pw || 'super123';

  const [isEditing, setIsEditing] = useState(false);
  const [showPw, setShowPw] = useState(false);

  const [superName, setSuperName] = useState(savedName);
  const [superEmail, setSuperEmail] = useState(savedEmail);
  const [platformName, setPlatformName] = useState(savedPlatform);
  const [supportPhone, setSupportPhone] = useState(savedPhone);
  const [superUsername, setSuperUsername] = useState(savedUsername);
  const [superPw, setSuperPw] = useState(savedPw);

  // SMTP Email Configuration State
  const [smtpServerState, setSmtpServerState] = useState('checking'); // checking | online | offline
  const [smtpConfigured, setSmtpConfigured] = useState(false);
  const [smtpHasPassword, setSmtpHasPassword] = useState(false);
  const [smtpEnabled, setSmtpEnabled] = useState(true);
  const [smtpHost, setSmtpHost] = useState('smtp.gmail.com');
  const [smtpPort, setSmtpPort] = useState('465');
  const [smtpSecure, setSmtpSecure] = useState(true);
  const [smtpUser, setSmtpUser] = useState('');
  const [smtpPass, setSmtpPass] = useState('');
  const [smtpFromName, setSmtpFromName] = useState('');
  const [smtpFromEmail, setSmtpFromEmail] = useState('');
  const [showSmtpPass, setShowSmtpPass] = useState(false);
  const [smtpSaving, setSmtpSaving] = useState(false);
  const [testEmailTo, setTestEmailTo] = useState(savedEmail || '');
  const [smtpTesting, setSmtpTesting] = useState(false);

  useEffect(() => {
    let active = true;
    fetchSmtpConfig().then((res) => {
      if (!active) return;
      if (res.ok && res.config) {
        setSmtpServerState('online');
        setSmtpConfigured(Boolean(res.config.configured));
        setSmtpHasPassword(Boolean(res.config.hasPassword));
        setSmtpEnabled(Boolean(res.config.enabled));
        setSmtpHost(res.config.host || 'smtp.gmail.com');
        setSmtpPort(String(res.config.port || 465));
        setSmtpSecure(Boolean(res.config.secure));
        setSmtpUser(res.config.user || '');
        setSmtpFromName(res.config.fromName || '');
        setSmtpFromEmail(res.config.fromEmail || '');
        if (res.config.user && !testEmailTo) setTestEmailTo(res.config.user);
      } else {
        setSmtpServerState('offline');
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handleSaveSmtp = async (e) => {
    e.preventDefault();
    if (!smtpHost.trim() || !smtpUser.trim()) {
      showToast('Enter SMTP host and email/username');
      return;
    }
    if (!smtpPass && !smtpHasPassword) {
      showToast('Enter SMTP app password');
      return;
    }
    setSmtpSaving(true);
    const portNum = Number(smtpPort) || 465;
    const res = await saveSmtpConfig({
      enabled: smtpEnabled,
      host: smtpHost.trim(),
      port: portNum,
      secure: smtpSecure,
      user: smtpUser.trim(),
      pass: smtpPass || undefined,
      fromName: smtpFromName.trim(),
      fromEmail: smtpFromEmail.trim() || smtpUser.trim(),
    });
    setSmtpSaving(false);
    if (res.ok && res.config) {
      setSmtpServerState('online');
      setSmtpConfigured(Boolean(res.config.configured));
      setSmtpHasPassword(Boolean(res.config.hasPassword));
      setSmtpPass('');
      showToast('SMTP settings saved successfully');
    } else {
      if (res.offline) setSmtpServerState('offline');
      showToast(res.error || 'Could not save SMTP settings');
    }
  };

  const handleTestSmtp = async () => {
    const target = testEmailTo.trim() || smtpUser.trim();
    if (!target || !target.includes('@')) {
      showToast('Enter a valid email to send test mail');
      return;
    }
    setSmtpTesting(true);
    const res = await sendTestSmtpEmail(target);
    setSmtpTesting(false);
    if (res.ok) {
      showToast(res.message || `Test email sent to ${target}`);
    } else {
      if (res.offline) setSmtpServerState('offline');
      showToast(res.error || 'Test email failed');
    }
  };

  const startEdit = () => {
    setSuperName(savedName);
    setSuperEmail(savedEmail);
    setPlatformName(savedPlatform);
    setSupportPhone(savedPhone);
    setSuperUsername(savedUsername);
    setSuperPw(savedPw);
    setIsEditing(true);
  };

  const cancelEdit = () => {
    setIsEditing(false);
    setShowPw(false);
  };

  const handleSave = (e) => {
    e.preventDefault();
    const ok = updatePlatformSettings({
      superName,
      superEmail,
      platformName,
      supportPhone,
      superUsername,
      superPw,
    });
    if (ok) {
      setIsEditing(false);
      setShowPw(false);
    }
  };

  return (
    <div className="sap-wrap">
      {/* Top Profile Banner */}
      <div className="sap-hero">
        <div className="sap-identity">
          <div className="sap-avatar">
            <span>{getInitials(savedName)}</span>
            <i className="sap-crown" aria-hidden="true">
              <NavIcon name="crown" />
            </i>
          </div>

          <div className="sap-id-text">
            <div className="sap-name-row">
              <h2>{savedName}</h2>
              <span className="sap-role-pill">Super Admin</span>
            </div>
            <p>
              {savedPlatform} · @{savedUsername}
              {savedEmail ? ` · ${savedEmail}` : ''}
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
        {/* Left: Profile & Account Details */}
        <div className="card sap-card">
          <div className="sap-card-head">
            <div>
              <h3>Account &amp; Platform Details</h3>
              <p>
                {isEditing
                  ? 'Update your details below and click Save Changes.'
                  : 'Your saved Super Admin identity, branding, and login credentials.'}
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
                <span>Full Name</span>
                <strong>{savedName}</strong>
              </div>
              <div className="sap-info-item">
                <span>Platform Brand Name</span>
                <strong>{savedPlatform}</strong>
              </div>
              <div className="sap-info-item">
                <span>Support WhatsApp / Phone</span>
                <strong>{savedPhone || 'Not set'}</strong>
              </div>
              <div className="sap-info-item">
                <span>Contact Email</span>
                <strong>{savedEmail || 'Not added yet'}</strong>
              </div>
              <div className="sap-info-item">
                <span>Super Admin Username</span>
                <code className="saas-code">{savedUsername}</code>
              </div>
              <div className="sap-info-item">
                <span>Password</span>
                <div className="sap-pw-view">
                  <code className="saas-code">
                    {showPw ? savedPw : '•'.repeat(Math.max(8, savedPw.length))}
                  </code>
                  <button
                    type="button"
                    className="sap-eye-btn"
                    onClick={() => setShowPw((v) => !v)}
                    title={showPw ? 'Hide password' : 'Show password'}
                    aria-label={showPw ? 'Hide password' : 'Show password'}
                  >
                    <EyeIcon off={showPw} />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSave} className="sap-form">
              <div className="sap-form-grid">
                <label className="sap-field">
                  <span>Full Name</span>
                  <input
                    value={superName}
                    onChange={(e) => setSuperName(e.target.value)}
                    placeholder="Main Admin"
                  />
                </label>
                <label className="sap-field">
                  <span>Platform Brand Name</span>
                  <input
                    value={platformName}
                    onChange={(e) => setPlatformName(e.target.value)}
                    placeholder="Library ERP"
                  />
                </label>
                <label className="sap-field">
                  <span>Support WhatsApp / Phone</span>
                  <input
                    value={supportPhone}
                    onChange={(e) => setSupportPhone(e.target.value)}
                    placeholder="9800098000"
                  />
                </label>
                <label className="sap-field">
                  <span>Contact Email</span>
                  <input
                    type="email"
                    value={superEmail}
                    onChange={(e) => setSuperEmail(e.target.value)}
                    placeholder="owner@libraryerp.in"
                  />
                </label>
                <label className="sap-field">
                  <span>Super Admin Username</span>
                  <input
                    value={superUsername}
                    onChange={(e) => setSuperUsername(e.target.value)}
                    placeholder="superadmin"
                  />
                </label>
                <label className="sap-field">
                  <span>Super Admin Password</span>
                  <div className="sap-pw-input">
                    <input
                      type={showPw ? 'text' : 'password'}
                      value={superPw}
                      onChange={(e) => setSuperPw(e.target.value)}
                      placeholder="Minimum 4 characters"
                    />
                    <button
                      type="button"
                      className="sap-eye-btn inside"
                      onClick={() => setShowPw((v) => !v)}
                      aria-label={showPw ? 'Hide password' : 'Show password'}
                    >
                      <EyeIcon off={showPw} />
                    </button>
                  </div>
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

        {/* Right: Platform Summary & Backup */}
        <div className="card sap-card sap-side-card">
          <div className="sap-card-head">
            <div>
              <h3>Platform Backup</h3>
              <p>Download a one-click full SaaS JSON backup.</p>
            </div>
          </div>

          <button
            type="button"
            className="sap-backup-btn"
            onClick={() => {
              exportSaasBackup(saasRegistry);
              showToast('Full SaaS backup downloaded');
            }}
          >
            <DownloadIcon />
            <span>Download Full SaaS Backup (JSON)</span>
          </button>

          <div className="sap-note">
            <NavIcon name="shield" />
            <span>
              Your username &amp; password control access to every library on <b>{savedPlatform}</b>.
            </span>
          </div>
        </div>
      </div>

      {/* Email / SMTP Settings Card */}
      <div className="card sap-card smtp-card">
        <div className="sap-card-head">
          <div>
            <h3>Email &amp; SMTP Settings</h3>
            <p>
              Automatically send student details, library name, plan summary, ID/password &amp; PDF receipt whenever an admin adds a new student.
            </p>
          </div>
          <span
            className={`smtp-pill ${
              smtpServerState === 'offline'
                ? 'off'
                : smtpConfigured && smtpEnabled
                ? 'ok'
                : 'warn'
            }`}
          >
            <i />
            {smtpServerState === 'checking'
              ? 'Checking...'
              : smtpServerState === 'offline'
              ? 'Mail Server Offline'
              : smtpConfigured && smtpEnabled
              ? 'Active & Ready'
              : smtpConfigured
              ? 'Disabled'
              : 'Not Configured'}
          </span>
        </div>

        {smtpServerState === 'offline' && (
          <div className="smtp-offline-note">
            Mail server chalane ke liye terminal me <code>npm run mail-server</code> run karein (port <code>3001</code>). Settings save karne ke baad har naye student ko welcome email aur PDF receipt automatically jayegi.
          </div>
        )}

        <form onSubmit={handleSaveSmtp} className="sap-form">
          <div className="smtp-grid">
            <label className="sap-field">
              <span>SMTP Host</span>
              <input
                value={smtpHost}
                onChange={(e) => setSmtpHost(e.target.value)}
                placeholder="smtp.gmail.com"
              />
            </label>
            <label className="sap-field">
              <span>SMTP Port</span>
              <select
                value={smtpPort}
                onChange={(e) => {
                  setSmtpPort(e.target.value);
                  setSmtpSecure(e.target.value === '465');
                }}
              >
                <option value="465">465 (SSL / TLS — Recommended)</option>
                <option value="587">587 (STARTTLS)</option>
              </select>
            </label>
            <label className="sap-field">
              <span>SMTP Email / Username</span>
              <input
                type="email"
                value={smtpUser}
                onChange={(e) => setSmtpUser(e.target.value)}
                placeholder="your-email@gmail.com"
              />
            </label>
            <label className="sap-field">
              <span>
                App Password {smtpHasPassword ? '(saved — leave blank to keep)' : ''}
              </span>
              <div className="sap-pw-input">
                <input
                  type={showSmtpPass ? 'text' : 'password'}
                  value={smtpPass}
                  onChange={(e) => setSmtpPass(e.target.value)}
                  placeholder={smtpHasPassword ? '••••••••••••' : '16-digit Gmail App Password'}
                />
                <button
                  type="button"
                  className="sap-eye-btn inside"
                  onClick={() => setShowSmtpPass((v) => !v)}
                  aria-label={showSmtpPass ? 'Hide password' : 'Show password'}
                >
                  <EyeIcon off={showSmtpPass} />
                </button>
              </div>
            </label>
            <label className="sap-field">
              <span>Default Sender Name (optional)</span>
              <input
                value={smtpFromName}
                onChange={(e) => setSmtpFromName(e.target.value)}
                placeholder="Auto-uses each library name"
              />
            </label>
            <label className="sap-field">
              <span>From Email (optional)</span>
              <input
                type="email"
                value={smtpFromEmail}
                onChange={(e) => setSmtpFromEmail(e.target.value)}
                placeholder="Same as SMTP email"
              />
            </label>
          </div>

          <div className="smtp-bottom-row">
            <label className="smtp-toggle-lbl">
              <input
                type="checkbox"
                checked={smtpEnabled}
                onChange={(e) => setSmtpEnabled(e.target.checked)}
              />
              <span>Auto-send welcome email &amp; PDF receipt when adding students</span>
            </label>
            <button type="submit" className="b" disabled={smtpSaving}>
              {smtpSaving ? 'Saving...' : 'Save SMTP Settings'}
            </button>
          </div>
        </form>

        <div className="smtp-test-bar">
          <input
            type="email"
            value={testEmailTo}
            onChange={(e) => setTestEmailTo(e.target.value)}
            placeholder="Enter email address for test mail..."
          />
          <button
            type="button"
            className="b s"
            disabled={smtpTesting}
            onClick={handleTestSmtp}
          >
            {smtpTesting ? 'Sending...' : 'Send Test Email'}
          </button>
        </div>
      </div>
    </div>
  );
}
