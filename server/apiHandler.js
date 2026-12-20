import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import nodemailer from 'nodemailer';
import {
  connectMongo,
  deleteTenantFromDb,
  getBootstrapData,
  getMongoStatus,
  getSmtpConfigFromDb,
  getTenantFromDb,
  saveRegistryToDb,
  saveSmtpConfigToDb,
  saveTenantToDb,
  seedBootstrapData,
} from './db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const ENV_PATH = path.join(ROOT_DIR, '.env');
const CONFIG_PATH = path.join(__dirname, 'smtp-config.json');

export function loadEnvFile() {
  if (!fs.existsSync(ENV_PATH)) return;
  const lines = fs.readFileSync(ENV_PATH, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnvFile();

export function readLocalSmtpConfig() {
  let fileCfg = {};
  if (fs.existsSync(CONFIG_PATH)) {
    try {
      fileCfg = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8')) || {};
    } catch {
      fileCfg = {};
    }
  }
  const envPort = Number(process.env.SMTP_PORT || 465);
  return {
    enabled:
      typeof fileCfg.enabled === 'boolean'
        ? fileCfg.enabled
        : Boolean(process.env.SMTP_USER && process.env.SMTP_PASS),
    host: String(fileCfg.host ?? process.env.SMTP_HOST ?? 'smtp.gmail.com').trim(),
    port: Number(fileCfg.port ?? envPort) || 465,
    secure:
      typeof fileCfg.secure === 'boolean'
        ? fileCfg.secure
        : Number(fileCfg.port ?? envPort) === 465,
    user: String(fileCfg.user ?? process.env.SMTP_USER ?? '').trim(),
    pass: String(fileCfg.pass ?? process.env.SMTP_PASS ?? ''),
    fromName: String(fileCfg.fromName ?? process.env.SMTP_FROM_NAME ?? '').trim(),
    fromEmail: String(
      fileCfg.fromEmail ?? process.env.SMTP_FROM_EMAIL ?? fileCfg.user ?? process.env.SMTP_USER ?? ''
    ).trim(),
  };
}

async function resolveSmtpConfig() {
  const baseCfg = readLocalSmtpConfig();
  try {
    const dbCfg = await getSmtpConfigFromDb();
    if (dbCfg && typeof dbCfg === 'object') {
      const port = Number(dbCfg.port ?? baseCfg.port ?? 465) || 465;
      return {
        enabled: typeof dbCfg.enabled === 'boolean' ? dbCfg.enabled : baseCfg.enabled,
        host: String(dbCfg.host ?? baseCfg.host).trim(),
        port,
        secure: typeof dbCfg.secure === 'boolean' ? dbCfg.secure : port === 465,
        user: String(dbCfg.user ?? baseCfg.user).trim(),
        pass: String(dbCfg.pass ?? baseCfg.pass ?? ''),
        fromName: String(dbCfg.fromName ?? baseCfg.fromName).trim(),
        fromEmail: String(dbCfg.fromEmail ?? dbCfg.user ?? baseCfg.fromEmail).trim(),
      };
    }
  } catch {
    // ignore DB fallback errors
  }
  return baseCfg;
}

async function persistSmtpConfig(cfg) {
  await saveSmtpConfigToDb(cfg).catch(() => false);
  try {
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2), 'utf8');
  } catch {
    // Vercel / read-only filesystem: MongoDB holds the config
  }
}

export function getPublicConfig(cfg) {
  return {
    enabled: Boolean(cfg.enabled),
    configured: Boolean(cfg.host && cfg.user && cfg.pass),
    host: cfg.host,
    port: cfg.port,
    secure: Boolean(cfg.secure),
    user: cfg.user,
    hasPassword: Boolean(cfg.pass),
    fromName: cfg.fromName,
    fromEmail: cfg.fromEmail || cfg.user,
  };
}

function createTransporter(cfg) {
  const cleanPass = String(cfg.pass || '').replace(/\s+/g, '');
  return nodemailer.createTransport({
    host: cfg.host,
    port: Number(cfg.port) || 465,
    secure: Boolean(cfg.secure),
    auth: {
      user: cfg.user,
      pass: cleanPass,
    },
  });
}

function esc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatInr(amount) {
  const num = Number(amount || 0);
  return `₹${num.toLocaleString('en-IN')}`;
}

function buildWelcomeEmailHtml({ student, library, plan, pay, portalUrl }) {
  const libName = esc(library?.name || 'Library ERP');
  const ownerName = esc(library?.ownerName || '');
  const libCity = esc(library?.city || '');
  const libPhone = esc(library?.phone || '');
  const studentName = esc(student?.name || 'Student');
  const studentId = esc(student?.uid || '-');
  const studentPhone = esc(student?.phone || '-');
  const studentEmail = esc(student?.email || '-');
  const studentAddr = esc(student?.addr || '-');
  const idProof = esc(student?.idProof || '-');
  const planName = esc(plan?.name || pay?.plan || '-');
  const planDays = esc(plan?.days ? `${plan.days} Days` : '-');
  const timeSlot = esc(student?.timeSlot || plan?.timeSlot || '-');
  const startDate = esc(student?.start || pay?.date || '-');
  const endDate = esc(student?.end || '-');
  const payMode = esc(pay?.mode || '-');
  const payId = esc(pay?.id ? `#${pay.id}` : '-');
  const payDate = esc(pay?.date || '-');
  const amtPaid = esc(formatInr(pay?.amt ?? plan?.price ?? 0));
  const loginPw = esc(student?.pw || '');
  const cleanUrl = esc(portalUrl || '');

  const libSub = [ownerName ? `Owner: ${ownerName}` : '', libCity, libPhone]
    .filter(Boolean)
    .join(' &middot; ');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Welcome to ${libName}</title>
</head>
<body style="margin:0;padding:0;background:#0f172a;font-family:'Segoe UI',Arial,sans-serif;color:#1e293b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f1f5f9;padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 12px 32px rgba(15,23,42,0.08);">
          <tr>
            <td style="background:linear-gradient(135deg,#0f172a 0%,#1e293b 100%);padding:26px 28px;border-bottom:4px solid #f59e0b;">
              <div style="font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:#fbbf24;margin-bottom:6px;">Membership Confirmed</div>
              <div style="font-size:24px;font-weight:800;color:#ffffff;line-height:1.2;">${libName}</div>
              ${libSub ? `<div style="font-size:12.5px;color:#cbd5e1;margin-top:6px;">${libSub}</div>` : ''}
            </td>
          </tr>
          <tr>
            <td style="padding:26px 28px 12px;">
              <p style="margin:0 0 8px;font-size:16px;font-weight:700;color:#0f172a;">Hello ${studentName},</p>
              <p style="margin:0;font-size:14px;line-height:1.6;color:#475569;">
                Welcome to <strong>${libName}</strong>! Your admission is complete and your student portal account is now active. Below are your details, plan summary, login credentials, and attached PDF receipt.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:10px 28px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#fffbeb;border:1.5px solid #f59e0b;border-radius:12px;">
                <tr>
                  <td style="padding:16px 18px;">
                    <div style="font-size:11.5px;font-weight:800;letter-spacing:0.9px;text-transform:uppercase;color:#b45309;margin-bottom:10px;">Student Portal Login Credentials</div>
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="4" style="font-size:13.5px;color:#1e293b;">
                      <tr>
                        <td style="color:#64748b;width:130px;">Student ID</td>
                        <td style="font-weight:700;font-family:Consolas,monospace;">${studentId}</td>
                      </tr>
                      <tr>
                        <td style="color:#64748b;">Mobile No.</td>
                        <td style="font-weight:700;">${studentPhone}</td>
                      </tr>
                      <tr>
                        <td style="color:#64748b;">Password</td>
                        <td style="font-weight:700;font-family:Consolas,monospace;">${loginPw}</td>
                      </tr>
                      ${cleanUrl ? `<tr>
                        <td style="color:#64748b;">Portal Link</td>
                        <td><a href="${cleanUrl}" style="color:#4f46e5;font-weight:700;text-decoration:none;">${cleanUrl}</a></td>
                      </tr>` : ''}
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:12px 28px 6px;">
              <div style="font-size:12px;font-weight:800;letter-spacing:0.8px;text-transform:uppercase;color:#475569;margin-bottom:8px;">Student Details</div>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;font-size:13.5px;">
                <tr style="background:#f8fafc;">
                  <td style="padding:9px 14px;color:#64748b;border-bottom:1px solid #e2e8f0;width:140px;">Full Name</td>
                  <td style="padding:9px 14px;font-weight:600;color:#0f172a;border-bottom:1px solid #e2e8f0;">${studentName}</td>
                </tr>
                <tr>
                  <td style="padding:9px 14px;color:#64748b;border-bottom:1px solid #e2e8f0;">Email</td>
                  <td style="padding:9px 14px;font-weight:600;color:#0f172a;border-bottom:1px solid #e2e8f0;">${studentEmail}</td>
                </tr>
                <tr style="background:#f8fafc;">
                  <td style="padding:9px 14px;color:#64748b;border-bottom:1px solid #e2e8f0;">ID Proof</td>
                  <td style="padding:9px 14px;font-weight:600;color:#0f172a;border-bottom:1px solid #e2e8f0;">${idProof}</td>
                </tr>
                <tr>
                  <td style="padding:9px 14px;color:#64748b;">Address</td>
                  <td style="padding:9px 14px;font-weight:600;color:#0f172a;">${studentAddr}</td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:12px 28px 18px;">
              <div style="font-size:12px;font-weight:800;letter-spacing:0.8px;text-transform:uppercase;color:#475569;margin-bottom:8px;">Membership Plan &amp; Receipt Summary</div>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;font-size:13.5px;">
                <tr style="background:#f8fafc;">
                  <td style="padding:9px 14px;color:#64748b;border-bottom:1px solid #e2e8f0;width:140px;">Receipt No.</td>
                  <td style="padding:9px 14px;font-weight:700;color:#0f172a;border-bottom:1px solid #e2e8f0;">${payId} (${payDate})</td>
                </tr>
                <tr>
                  <td style="padding:9px 14px;color:#64748b;border-bottom:1px solid #e2e8f0;">Plan Name</td>
                  <td style="padding:9px 14px;font-weight:600;color:#0f172a;border-bottom:1px solid #e2e8f0;">${planName} (${planDays})</td>
                </tr>
                <tr style="background:#f8fafc;">
                  <td style="padding:9px 14px;color:#64748b;border-bottom:1px solid #e2e8f0;">Time Slot</td>
                  <td style="padding:9px 14px;font-weight:600;color:#0f172a;border-bottom:1px solid #e2e8f0;">${timeSlot}</td>
                </tr>
                <tr>
                  <td style="padding:9px 14px;color:#64748b;border-bottom:1px solid #e2e8f0;">Validity</td>
                  <td style="padding:9px 14px;font-weight:600;color:#0f172a;border-bottom:1px solid #e2e8f0;">${startDate} to ${endDate}</td>
                </tr>
                <tr style="background:#ecfdf5;">
                  <td style="padding:11px 14px;color:#065f46;font-weight:700;">Total Paid (${payMode})</td>
                  <td style="padding:11px 14px;font-weight:800;font-size:17px;color:#047857;">${amtPaid}</td>
                </tr>
              </table>
              <p style="margin:12px 0 0;font-size:12.5px;color:#64748b;">
                Your official PDF payment receipt from <strong>${libName}</strong> is attached to this email.
              </p>
            </td>
          </tr>
          <tr>
            <td style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:16px 28px;text-align:center;font-size:12px;color:#64748b;">
              Happy Studying!<br />
              <strong style="color:#0f172a;">${libName}</strong>${ownerName ? ` &middot; ${ownerName}` : ''}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function buildTenantWelcomeEmailHtml({
  tenant,
  plan,
  durationDays,
  platformName,
  supportPhone,
  supportEmail,
  portalUrl,
}) {
  const plat = esc(platformName || 'Library ERP');
  const libName = esc(tenant?.name || 'Your Library');
  const ownerName = esc(tenant?.ownerName || 'Library Owner');
  const city = esc(tenant?.city || '');
  const phone = esc(tenant?.phone || '');
  const username = esc(tenant?.adminUsername || '-');
  const pw = esc(tenant?.adminPw || '-');
  const prefix = esc(tenant?.studentPrefix || 'LIB');
  const planName = esc(plan?.name || tenant?.planId || 'Starter');
  const feeText = esc(formatInr(tenant?.monthlyFee ?? plan?.price ?? 0));
  const daysText = esc(`${durationDays || plan?.days || 30} Days`);
  const startDate = esc(tenant?.createdAt || '-');
  const expiryDate = esc(tenant?.expiresAt || '-');
  const maxSeats = esc(tenant?.maxSeats ?? plan?.maxSeats ?? 40);
  const maxStudents = esc(tenant?.maxStudents ?? plan?.maxStudents ?? 100);
  const cleanUrl = esc(portalUrl || '');
  const cleanSupPhone = esc(supportPhone || '');
  const cleanSupEmail = esc(supportEmail || '');

  const features = [
    `Up to ${maxSeats} library seats &amp; live seat availability chart`,
    `Up to ${maxStudents} active student accounts with isolated data`,
    'QR code check-in / check-out attendance &amp; live inside tracker',
    'Automatic PDF payment receipts with your library name &amp; owner signature',
    'Multi-sheet Excel backup (Monthly, Yearly &amp; Custom date range)',
    'Follow Up &amp; automatic membership expiry reminders/alerts',
    '1-Day Walk-In Pass desk &amp; dedicated Student Portal',
    'Built-in WhatsApp-style Student Complaints &amp; Support chat',
  ];

  const featuresHtml = features
    .map(
      (f) => `<tr>
        <td style="padding:5px 0;font-size:13.5px;color:#334155;vertical-align:top;width:22px;">&#10003;</td>
        <td style="padding:5px 0;font-size:13.5px;color:#334155;line-height:1.45;">${f}</td>
      </tr>`
    )
    .join('');

  const subLine = [city, phone].filter(Boolean).join(' &middot; ');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Welcome to ${plat}</title>
</head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:'Segoe UI',Arial,sans-serif;color:#1e293b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f1f5f9;padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 12px 32px rgba(15,23,42,0.08);">
          <tr>
            <td style="background:linear-gradient(135deg,#0f172a 0%,#1e1b4b 100%);padding:26px 28px;border-bottom:4px solid #f59e0b;">
              <div style="font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:#fbbf24;margin-bottom:6px;">${plat} &middot; Account Activated</div>
              <div style="font-size:24px;font-weight:800;color:#ffffff;line-height:1.2;">${libName}</div>
              ${subLine ? `<div style="font-size:12.5px;color:#cbd5e1;margin-top:6px;">${subLine}</div>` : ''}
            </td>
          </tr>
          <tr>
            <td style="padding:26px 28px 12px;">
              <p style="margin:0 0 8px;font-size:16px;font-weight:700;color:#0f172a;">Hello ${ownerName},</p>
              <p style="margin:0;font-size:14px;line-height:1.6;color:#475569;">
                Congratulations! Your library <strong>${libName}</strong> is now live on <strong>${plat}</strong>. Below are your Admin login credentials, active subscription plan details, expiry date, and included features.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:10px 28px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#fffbeb;border:1.5px solid #f59e0b;border-radius:12px;">
                <tr>
                  <td style="padding:16px 18px;">
                    <div style="font-size:11.5px;font-weight:800;letter-spacing:0.9px;text-transform:uppercase;color:#b45309;margin-bottom:10px;">Admin Portal Login Credentials</div>
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="4" style="font-size:13.5px;color:#1e293b;">
                      <tr>
                        <td style="color:#64748b;width:140px;">Admin Username</td>
                        <td style="font-weight:700;font-family:Consolas,monospace;">${username}</td>
                      </tr>
                      <tr>
                        <td style="color:#64748b;">Password</td>
                        <td style="font-weight:700;font-family:Consolas,monospace;">${pw}</td>
                      </tr>
                      <tr>
                        <td style="color:#64748b;">Student ID Prefix</td>
                        <td style="font-weight:700;font-family:Consolas,monospace;">${prefix}</td>
                      </tr>
                      ${cleanUrl ? `<tr>
                        <td style="color:#64748b;">Login Link</td>
                        <td><a href="${cleanUrl}" style="color:#4f46e5;font-weight:700;text-decoration:none;">${cleanUrl}</a></td>
                      </tr>` : ''}
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:12px 28px 6px;">
              <div style="font-size:12px;font-weight:800;letter-spacing:0.8px;text-transform:uppercase;color:#475569;margin-bottom:8px;">Your Subscription Plan &amp; Expiry</div>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;font-size:13.5px;">
                <tr style="background:#f8fafc;">
                  <td style="padding:9px 14px;color:#64748b;border-bottom:1px solid #e2e8f0;width:150px;">Plan Name</td>
                  <td style="padding:9px 14px;font-weight:700;color:#0f172a;border-bottom:1px solid #e2e8f0;">${planName}</td>
                </tr>
                <tr>
                  <td style="padding:9px 14px;color:#64748b;border-bottom:1px solid #e2e8f0;">Plan Fee / Duration</td>
                  <td style="padding:9px 14px;font-weight:600;color:#0f172a;border-bottom:1px solid #e2e8f0;">${feeText} &middot; ${daysText}</td>
                </tr>
                <tr style="background:#f8fafc;">
                  <td style="padding:9px 14px;color:#64748b;border-bottom:1px solid #e2e8f0;">Seat &amp; Student Limit</td>
                  <td style="padding:9px 14px;font-weight:600;color:#0f172a;border-bottom:1px solid #e2e8f0;">${maxSeats} Seats &middot; ${maxStudents} Students</td>
                </tr>
                <tr>
                  <td style="padding:9px 14px;color:#64748b;border-bottom:1px solid #e2e8f0;">Start Date</td>
                  <td style="padding:9px 14px;font-weight:600;color:#0f172a;border-bottom:1px solid #e2e8f0;">${startDate}</td>
                </tr>
                <tr style="background:#fef2f2;">
                  <td style="padding:11px 14px;color:#991b1b;font-weight:700;">Expiry Date</td>
                  <td style="padding:11px 14px;font-weight:800;font-size:15px;color:#b91c1c;">${expiryDate}</td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:14px 28px 20px;">
              <div style="font-size:12px;font-weight:800;letter-spacing:0.8px;text-transform:uppercase;color:#475569;margin-bottom:8px;">Features Included In Your Plan</div>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:12px 16px;">
                ${featuresHtml}
              </table>
            </td>
          </tr>
          <tr>
            <td style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:16px 28px;text-align:center;font-size:12px;color:#64748b;line-height:1.5;">
              Need help or want to renew your plan?${cleanSupPhone ? `<br />WhatsApp / Call: <strong style="color:#0f172a;">${cleanSupPhone}</strong>` : ''}${cleanSupEmail ? ` &middot; ${cleanSupEmail}` : ''}<br />
              Powered by <strong style="color:#0f172a;">${plat}</strong>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function sendJson(res, status, data) {
  const payload = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(payload);
}

function readJsonBody(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return Promise.resolve(req.body);
  }
  if (typeof req.body === 'string') {
    try {
      return Promise.resolve(req.body ? JSON.parse(req.body) : {});
    } catch {
      return Promise.reject(new Error('Invalid JSON payload'));
    }
  }
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 12 * 1024 * 1024) {
        reject(new Error('Request body too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

export async function handleApiRequest(req, res) {
  const urlPath = (req.url || '/').split('?')[0];

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    res.end();
    return true;
  }

  if (!urlPath.startsWith('/api/')) {
    return false;
  }

  try {
    if (req.method === 'GET' && urlPath === '/api/health') {
      await connectMongo();
      const cfg = await resolveSmtpConfig();
      const mongo = getMongoStatus();
      sendJson(res, 200, {
        ok: true,
        smtpConfigured: Boolean(cfg.host && cfg.user && cfg.pass),
        smtpEnabled: Boolean(cfg.enabled),
        mongoConfigured: mongo.configured,
        mongoConnected: mongo.connected,
        mongoDbName: mongo.dbName,
        mongoError: mongo.error || undefined,
      });
      return true;
    }

    if (req.method === 'GET' && urlPath === '/api/db/bootstrap') {
      const boot = await getBootstrapData();
      if (!boot) {
        sendJson(res, 503, {
          ok: false,
          error: getMongoStatus().error || 'MongoDB not connected',
        });
        return true;
      }
      sendJson(res, 200, { ok: true, ...boot });
      return true;
    }

    if (req.method === 'POST' && urlPath === '/api/db/bootstrap') {
      const body = await readJsonBody(req);
      const seeded = await seedBootstrapData(body.registry, body.tenantsData);
      const boot = await getBootstrapData();
      sendJson(res, 200, {
        ok: Boolean(boot),
        seeded,
        ...(boot || {}),
      });
      return true;
    }

    if (req.method === 'PUT' && urlPath === '/api/db/registry') {
      const body = await readJsonBody(req);
      if (!body?.registry) {
        sendJson(res, 400, { ok: false, error: 'Missing registry payload' });
        return true;
      }
      const saved = await saveRegistryToDb(body.registry);
      if (!saved) {
        sendJson(res, 503, {
          ok: false,
          error: getMongoStatus().error || 'MongoDB not connected',
        });
        return true;
      }
      sendJson(res, 200, { ok: true });
      return true;
    }

    if (urlPath.startsWith('/api/db/tenant/')) {
      const tenantId = decodeURIComponent(urlPath.slice('/api/db/tenant/'.length)).trim();
      if (!tenantId) {
        sendJson(res, 400, { ok: false, error: 'Missing tenant ID' });
        return true;
      }

      if (req.method === 'GET') {
        const data = await getTenantFromDb(tenantId);
        sendJson(res, 200, { ok: true, data });
        return true;
      }

      if (req.method === 'PUT') {
        const body = await readJsonBody(req);
        if (!body?.state) {
          sendJson(res, 400, { ok: false, error: 'Missing tenant state' });
          return true;
        }
        const saved = await saveTenantToDb(tenantId, body.state);
        if (!saved) {
          sendJson(res, 503, {
            ok: false,
            error: getMongoStatus().error || 'MongoDB not connected',
          });
          return true;
        }
        sendJson(res, 200, { ok: true });
        return true;
      }

      if (req.method === 'DELETE') {
        const deleted = await deleteTenantFromDb(tenantId);
        if (!deleted) {
          sendJson(res, 503, {
            ok: false,
            error: getMongoStatus().error || 'MongoDB not connected',
          });
          return true;
        }
        sendJson(res, 200, { ok: true });
        return true;
      }
    }

    if (req.method === 'GET' && urlPath === '/api/smtp') {
      const cfg = await resolveSmtpConfig();
      sendJson(res, 200, { ok: true, config: getPublicConfig(cfg) });
      return true;
    }

    if (req.method === 'POST' && urlPath === '/api/smtp') {
      const body = await readJsonBody(req);
      const prev = await resolveSmtpConfig();
      const port = Number(body.port ?? prev.port ?? 465) || 465;
      const next = {
        enabled: typeof body.enabled === 'boolean' ? body.enabled : prev.enabled,
        host: String(body.host ?? prev.host ?? 'smtp.gmail.com').trim(),
        port,
        secure: typeof body.secure === 'boolean' ? body.secure : port === 465,
        user: String(body.user ?? prev.user ?? '').trim(),
        pass: body.pass ? String(body.pass) : prev.pass,
        fromName: String(body.fromName ?? prev.fromName ?? '').trim(),
        fromEmail: String(body.fromEmail ?? body.user ?? prev.fromEmail ?? '').trim(),
      };
      await persistSmtpConfig(next);
      sendJson(res, 200, { ok: true, config: getPublicConfig(next) });
      return true;
    }

    if (req.method === 'POST' && urlPath === '/api/smtp/test') {
      const body = await readJsonBody(req);
      const cfg = await resolveSmtpConfig();
      const to = String(body.to || cfg.user || '').trim();
      if (!cfg.host || !cfg.user || !cfg.pass) {
        sendJson(res, 400, {
          ok: false,
          error: 'Please save SMTP host, email and app password first.',
        });
        return true;
      }
      if (!to || !to.includes('@')) {
        sendJson(res, 400, { ok: false, error: 'Enter a valid test recipient email.' });
        return true;
      }
      const transporter = createTransporter(cfg);
      await transporter.verify();
      await transporter.sendMail({
        from: `"${cfg.fromName || 'Library ERP'}" <${cfg.fromEmail || cfg.user}>`,
        to,
        subject: 'SMTP Test Email - Library ERP',
        text: 'Your Library ERP SMTP email configuration is working properly!',
        html: `<div style="font-family:Segoe UI,Arial,sans-serif;padding:20px;background:#f8fafc;border-radius:12px;border:1px solid #e2e8f0;max-width:480px;">
          <h2 style="margin:0 0 8px;color:#0f172a;">SMTP Connected!</h2>
          <p style="margin:0;color:#475569;font-size:14px;">Your Library ERP mail server is working properly. New student welcome emails &amp; PDF receipts will now be delivered automatically.</p>
        </div>`,
      });
      sendJson(res, 200, { ok: true, message: `Test email sent to ${to}` });
      return true;
    }

    if (req.method === 'POST' && urlPath === '/api/email/welcome') {
      const body = await readJsonBody(req);
      const cfg = await resolveSmtpConfig();
      if (!cfg.enabled) {
        sendJson(res, 400, {
          ok: false,
          code: 'SMTP_DISABLED',
          error: 'Welcome email is disabled in Super Admin → Profile → Email (SMTP).',
        });
        return true;
      }
      if (!cfg.host || !cfg.user || !cfg.pass) {
        sendJson(res, 400, {
          ok: false,
          code: 'SMTP_NOT_CONFIGURED',
          error: 'SMTP not configured yet. Set it up in Super Admin → Profile → Email (SMTP).',
        });
        return true;
      }
      const { student, library, plan, pay, portalUrl, pdfBase64, pdfFileName } = body;
      const recipient = String(student?.email || '').trim();
      if (!recipient || !recipient.includes('@')) {
        sendJson(res, 400, { ok: false, error: 'Student email address is invalid.' });
        return true;
      }

      const libName = String(library?.name || cfg.fromName || 'Library ERP').trim();
      const fromAddr = cfg.fromEmail || cfg.user;
      const html = buildWelcomeEmailHtml({ student, library, plan, pay, portalUrl });

      const textLines = [
        `Welcome to ${libName}!`,
        ``,
        `Hello ${student?.name || 'Student'},`,
        `Your membership is confirmed. Here are your details:`,
        ``,
        `Student ID : ${student?.uid || '-'}`,
        `Mobile     : ${student?.phone || '-'}`,
        `Password   : ${student?.pw || '-'}`,
        portalUrl ? `Portal     : ${portalUrl}` : '',
        ``,
        `Plan       : ${plan?.name || pay?.plan || '-'} (${plan?.days || '-'} days)`,
        `Time Slot  : ${student?.timeSlot || '-'}`,
        `Validity   : ${student?.start || '-'} to ${student?.end || '-'}`,
        `Receipt #  : ${pay?.id || '-'} (${pay?.date || '-'})`,
        `Total Paid : ${formatInr(pay?.amt ?? plan?.price ?? 0)} (${pay?.mode || '-'})`,
        ``,
        `Your official PDF payment receipt is attached.`,
      ].filter(Boolean);

      const attachments = [];
      if (pdfBase64) {
        const cleanBase64 = String(pdfBase64).replace(/^data:application\/pdf;[^,]+,/, '');
        attachments.push({
          filename: pdfFileName || `${libName.replace(/[^a-zA-Z0-9]+/g, '-')}-Receipt-${pay?.id || '1'}.pdf`,
          content: Buffer.from(cleanBase64, 'base64'),
          contentType: 'application/pdf',
        });
      }

      const transporter = createTransporter(cfg);
      const info = await transporter.sendMail({
        from: `"${libName}" <${fromAddr}>`,
        to: recipient,
        subject: `Welcome to ${libName} - Login Credentials & Receipt #${pay?.id || ''}`.trim(),
        text: textLines.join('\n'),
        html,
        attachments,
      });

      sendJson(res, 200, {
        ok: true,
        messageId: info.messageId,
        to: recipient,
      });
      return true;
    }

    if (req.method === 'POST' && urlPath === '/api/email/tenant-welcome') {
      const body = await readJsonBody(req);
      const cfg = await resolveSmtpConfig();
      if (!cfg.enabled) {
        sendJson(res, 400, {
          ok: false,
          code: 'SMTP_DISABLED',
          error: 'Email is disabled in Super Admin → Profile → Email & SMTP Settings.',
        });
        return true;
      }
      if (!cfg.host || !cfg.user || !cfg.pass) {
        sendJson(res, 400, {
          ok: false,
          code: 'SMTP_NOT_CONFIGURED',
          error: 'SMTP not configured yet.',
        });
        return true;
      }
      const { tenant, plan, durationDays, platformName, supportPhone, supportEmail, portalUrl } = body;
      const recipient = String(tenant?.email || '').trim();
      if (!recipient || !recipient.includes('@')) {
        sendJson(res, 400, { ok: false, error: 'Library owner email address is invalid.' });
        return true;
      }

      const plat = String(platformName || cfg.fromName || 'Library ERP').trim();
      const fromAddr = cfg.fromEmail || cfg.user;
      const libName = String(tenant?.name || 'Your Library').trim();
      const planName = String(plan?.name || tenant?.planId || 'Starter').trim();
      const daysVal = Number(durationDays || plan?.days || 30);

      const html = buildTenantWelcomeEmailHtml({
        tenant,
        plan,
        durationDays: daysVal,
        platformName: plat,
        supportPhone,
        supportEmail,
        portalUrl,
      });

      const textLines = [
        `Welcome to ${plat}!`,
        ``,
        `Hello ${tenant?.ownerName || 'Library Owner'},`,
        `Your library "${libName}" has been activated on ${plat}.`,
        ``,
        `--- ADMIN LOGIN CREDENTIALS ---`,
        `Username          : ${tenant?.adminUsername || '-'}`,
        `Password          : ${tenant?.adminPw || '-'}`,
        `Student ID Prefix : ${tenant?.studentPrefix || 'LIB'}`,
        portalUrl ? `Portal Link       : ${portalUrl}` : '',
        ``,
        `--- SUBSCRIPTION PLAN & EXPIRY ---`,
        `Plan Name         : ${planName}`,
        `Plan Fee          : ${formatInr(tenant?.monthlyFee ?? plan?.price ?? 0)} (${daysVal} days)`,
        `Max Seats         : ${tenant?.maxSeats ?? plan?.maxSeats ?? 40}`,
        `Max Students      : ${tenant?.maxStudents ?? plan?.maxStudents ?? 100}`,
        `Start Date        : ${tenant?.createdAt || '-'}`,
        `Expiry Date       : ${tenant?.expiresAt || '-'}`,
        ``,
        `--- FEATURES INCLUDED ---`,
        `- QR code attendance & live seat chart`,
        `- Student & membership plan management`,
        `- Automatic PDF receipts with owner signature`,
        `- Multi-sheet Excel backup (Monthly, Yearly & Range)`,
        `- Follow Up & automatic expiry alerts`,
        `- 1-Day Walk-In Pass desk & Student Portal`,
        `- WhatsApp-style Complaints chat`,
        ``,
        supportPhone ? `Support: ${supportPhone}` : '',
      ].filter(Boolean);

      const transporter = createTransporter(cfg);
      const info = await transporter.sendMail({
        from: `"${plat}" <${fromAddr}>`,
        to: recipient,
        subject: `Welcome to ${plat} - ${libName} Plan, Features & Login Details`,
        text: textLines.join('\n'),
        html,
      });

      sendJson(res, 200, {
        ok: true,
        messageId: info.messageId,
        to: recipient,
      });
      return true;
    }

    sendJson(res, 404, { ok: false, error: 'Not found' });
    return true;
  } catch (err) {
    console.error('[API Error]', err);
    sendJson(res, 500, {
      ok: false,
      error: err?.message || 'Failed to process request',
    });
    return true;
  }
}
