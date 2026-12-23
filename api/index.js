import crypto from 'node:crypto';
import dns from 'node:dns';
import fs from 'node:fs';
import path from 'node:path';
import { MongoClient } from 'mongodb';
import nodemailer from 'nodemailer';

let client = null;
let dbInstance = null;
let connectPromise = null;
let lastError = '';

function loadLocalEnvIfNeeded() {
  if (process.env.VERCEL || process.env.MONGODB_URI) return;
  try {
    const envPath = path.resolve(process.cwd(), '.env');
    if (!fs.existsSync(envPath)) return;
    const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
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
  } catch {
    // ignore local .env read errors in serverless environments
  }
}

function inferDbName(uri) {
  if (!uri) return '';
  try {
    const withoutQuery = uri.split('?')[0];
    const match = withoutQuery.match(/^mongodb(?:\+srv)?:\/\/[^/]+\/([^/]+)$/);
    return match?.[1] ? decodeURIComponent(match[1]) : '';
  } catch {
    return '';
  }
}

function getMongoConfig() {
  loadLocalEnvIfNeeded();
  const uri = String(process.env.MONGODB_URI || '').trim();
  const dbName =
    String(process.env.MONGODB_DB_NAME || '').trim() || inferDbName(uri) || 'libraone';
  return { uri, dbName };
}

async function connectMongo() {
  const { uri, dbName } = getMongoConfig();
  if (!uri) {
    lastError = 'MONGODB_URI is not configured';
    return null;
  }
  if (dbInstance) return dbInstance;
  if (connectPromise) return connectPromise;

  connectPromise = (async () => {
    const attemptConnect = async () => {
      const nextClient = new MongoClient(uri, {
        serverSelectionTimeoutMS: 8000,
        maxPoolSize: 10,
      });
      await nextClient.connect();
      const db = nextClient.db(dbName);
      await db.command({ ping: 1 });
      return { nextClient, db };
    };

    try {
      let result;
      try {
        result = await attemptConnect();
      } catch (firstErr) {
        const msg = String(firstErr?.message || '');
        if (
          uri.startsWith('mongodb+srv://') &&
          (msg.includes('querySrv') || msg.includes('ECONNREFUSED') || msg.includes('ETIMEOUT'))
        ) {
          dns.setServers(['8.8.8.8', '1.1.1.1']);
          result = await attemptConnect();
        } else {
          throw firstErr;
        }
      }
      client = result.nextClient;
      dbInstance = result.db;
      lastError = '';
      return dbInstance;
    } catch (err) {
      lastError = err?.message || 'Failed to connect to MongoDB';
      client = null;
      dbInstance = null;
      return null;
    } finally {
      connectPromise = null;
    }
  })();

  return connectPromise;
}

function getMongoStatus() {
  const { uri, dbName } = getMongoConfig();
  return {
    configured: Boolean(uri),
    connected: Boolean(dbInstance),
    dbName,
    error: dbInstance ? '' : lastError,
  };
}

async function syncAccountCollectionsFromRegistry(db, registry) {
  if (!db || !registry) return;
  const now = new Date();
  const sa = registry.superAdmin || {};
  await db.collection('superadmins').updateOne(
    { _id: 'main' },
    {
      $set: {
        role: 'superadmin',
        username: String(sa.username || 'superadmin'),
        pw: String(sa.pw || ''),
        name: String(sa.name || 'Main Admin'),
        email: String(sa.email || ''),
        platformName: String(registry.platformName || 'Library ERP'),
        supportPhone: String(registry.supportPhone || ''),
        updatedAt: now,
      },
    },
    { upsert: true }
  );

  const tenants = Array.isArray(registry.tenants) ? registry.tenants : [];
  const activeTenantIds = tenants.map((t) => String(t.id));
  await db.collection('admins').deleteMany({ _id: { $nin: activeTenantIds } });
  for (const t of tenants) {
    if (!t?.id) continue;
    await db.collection('admins').updateOne(
      { _id: String(t.id) },
      {
        $set: {
          role: 'admin',
          tenantId: String(t.id),
          libraryName: String(t.name || ''),
          ownerName: String(t.ownerName || ''),
          adminUsername: String(t.adminUsername || ''),
          adminPw: String(t.adminPw || ''),
          phone: String(t.phone || ''),
          email: String(t.email || ''),
          city: String(t.city || ''),
          studentPrefix: String(t.studentPrefix || 'LIB'),
          planId: String(t.planId || ''),
          status: String(t.status || 'active'),
          expiresAt: String(t.expiresAt || ''),
          updatedAt: now,
        },
      },
      { upsert: true }
    );
  }
}

async function syncStudentCollectionForTenant(db, tenantId, tenantState, libraryName = '') {
  if (!db || !tenantId || !tenantState) return;
  const now = new Date();
  const students = Array.isArray(tenantState.students) ? tenantState.students : [];
  const activeIds = [];

  for (const stu of students) {
    if (!stu || stu.id === undefined || stu.id === null) continue;
    const docId = `${tenantId}::${stu.id}`;
    activeIds.push(docId);
    await db.collection('students').updateOne(
      { _id: docId },
      {
        $set: {
          role: 'student',
          tenantId: String(tenantId),
          libraryName: String(libraryName || ''),
          id: stu.id,
          uid: String(stu.uid || ''),
          pw: String(stu.pw || ''),
          name: String(stu.name || ''),
          phone: String(stu.phone || ''),
          email: String(stu.email || ''),
          addr: String(stu.addr || ''),
          plan: stu.plan,
          timeSlot: String(stu.timeSlot || ''),
          idProof: String(stu.idProof || ''),
          seat: String(stu.seat || ''),
          start: String(stu.start || ''),
          end: String(stu.end || ''),
          addons: Array.isArray(stu.addons) ? stu.addons : [],
          updatedAt: now,
        },
      },
      { upsert: true }
    );
  }

  await db.collection('students').deleteMany({
    tenantId: String(tenantId),
    _id: { $nin: activeIds },
  });
}

async function getBootstrapData() {
  const db = await connectMongo();
  if (!db) return null;

  const metaDoc = await db.collection('app_meta').findOne({ _id: 'main' });
  if (!metaDoc?.registry) {
    return { initialized: false, registry: null, tenantsData: {} };
  }

  const tenantDocs = await db.collection('tenants').find({}).toArray();
  const tenantsData = {};
  for (const doc of tenantDocs) {
    if (doc?._id && doc.data) {
      tenantsData[String(doc._id)] = { ...doc.data, sess: null };
    }
  }

  // Ensure superadmins, admins, and students collections are populated
  const hasSuperAdmin = await db.collection('superadmins').findOne({ _id: 'main' });
  if (!hasSuperAdmin) {
    await syncAccountCollectionsFromRegistry(db, metaDoc.registry);
    const tenantNameMap = new Map(
      (metaDoc.registry.tenants || []).map((t) => [String(t.id), String(t.name || '')])
    );
    for (const [tid, tData] of Object.entries(tenantsData)) {
      await syncStudentCollectionForTenant(db, tid, tData, tenantNameMap.get(tid) || '');
    }
  }

  return { initialized: true, registry: metaDoc.registry, tenantsData };
}

async function seedBootstrapData(registry, tenantsData = {}) {
  const db = await connectMongo();
  if (!db || !registry) return false;

  const existing = await db.collection('app_meta').findOne({ _id: 'main' });
  if (existing?.registry) return false;

  const now = new Date();
  await db.collection('app_meta').updateOne(
    { _id: 'main' },
    { $set: { registry, updatedAt: now } },
    { upsert: true }
  );
  await syncAccountCollectionsFromRegistry(db, registry);

  const tenantNameMap = new Map(
    (registry.tenants || []).map((t) => [String(t.id), String(t.name || '')])
  );
  for (const [tenantId, data] of Object.entries(tenantsData || {})) {
    if (!tenantId || !data) continue;
    await db.collection('tenants').updateOne(
      { _id: String(tenantId) },
      { $set: { data: { ...data, sess: null }, updatedAt: now } },
      { upsert: true }
    );
    await syncStudentCollectionForTenant(
      db,
      String(tenantId),
      data,
      tenantNameMap.get(String(tenantId)) || ''
    );
  }
  return true;
}

async function saveRegistryToDb(registry) {
  const db = await connectMongo();
  if (!db || !registry) return false;
  await db.collection('app_meta').updateOne(
    { _id: 'main' },
    { $set: { registry, updatedAt: new Date() } },
    { upsert: true }
  );
  await syncAccountCollectionsFromRegistry(db, registry);
  return true;
}

async function getTenantFromDb(tenantId) {
  const db = await connectMongo();
  if (!db || !tenantId) return null;
  const doc = await db.collection('tenants').findOne({ _id: String(tenantId) });
  return doc?.data ? { ...doc.data, sess: null } : null;
}

async function saveTenantToDb(tenantId, tenantState) {
  const db = await connectMongo();
  if (!db || !tenantId || !tenantState) return false;
  await db.collection('tenants').updateOne(
    { _id: String(tenantId) },
    { $set: { data: { ...tenantState, sess: null }, updatedAt: new Date() } },
    { upsert: true }
  );
  const metaDoc = await db.collection('app_meta').findOne({ _id: 'main' });
  const tenantMeta = (metaDoc?.registry?.tenants || []).find(
    (t) => String(t.id) === String(tenantId)
  );
  await syncStudentCollectionForTenant(db, String(tenantId), tenantState, tenantMeta?.name || '');
  return true;
}

async function deleteTenantFromDb(tenantId) {
  const db = await connectMongo();
  if (!db || !tenantId) return false;
  const tid = String(tenantId);
  await db.collection('tenants').deleteOne({ _id: tid });
  await db.collection('admins').deleteOne({ _id: tid });
  await db.collection('students').deleteMany({ tenantId: tid });
  const metaDoc = await db.collection('app_meta').findOne({ _id: 'main' });
  if (metaDoc?.registry) {
    const nextReg = {
      ...metaDoc.registry,
      tenants: (metaDoc.registry.tenants || []).filter((t) => String(t.id) !== tid),
      saasPayments: (metaDoc.registry.saasPayments || []).filter(
        (p) => String(p.tenantId || '') !== tid
      ),
    };
    await db.collection('app_meta').updateOne(
      { _id: 'main' },
      { $set: { registry: nextReg, updatedAt: new Date() } },
      { upsert: true }
    );
  }
  return true;
}

function readEnvSmtpConfig() {
  loadLocalEnvIfNeeded();
  const envPort = Number(process.env.SMTP_PORT || 465);
  return {
    enabled: Boolean(process.env.SMTP_USER && process.env.SMTP_PASS),
    host: String(process.env.SMTP_HOST || 'smtp.gmail.com').trim(),
    port: envPort || 465,
    secure: envPort === 465,
    user: String(process.env.SMTP_USER || '').trim(),
    pass: String(process.env.SMTP_PASS || ''),
    fromName: String(process.env.SMTP_FROM_NAME || '').trim(),
    fromEmail: String(process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER || '').trim(),
  };
}

async function resolveSmtpConfig() {
  const baseCfg = readEnvSmtpConfig();
  try {
    const db = await connectMongo();
    const doc = db ? await db.collection('app_meta').findOne({ _id: 'smtp_config' }) : null;
    const dbCfg = doc?.config;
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
    // ignore DB errors and use env fallback
  }
  return baseCfg;
}

async function persistSmtpConfig(config) {
  const db = await connectMongo();
  if (!db || !config) return false;
  await db.collection('app_meta').updateOne(
    { _id: 'smtp_config' },
    { $set: { config, updatedAt: new Date() } },
    { upsert: true }
  );
  return true;
}

function getPublicConfig(cfg) {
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
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`;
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
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /><title>Welcome to ${libName}</title></head>
<body style="margin:0;padding:0;background:#0f172a;font-family:'Segoe UI',Arial,sans-serif;color:#1e293b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f1f5f9;padding:28px 14px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 12px 32px rgba(15,23,42,0.08);">
        <tr><td style="background:linear-gradient(135deg,#0f172a 0%,#1e293b 100%);padding:26px 28px;border-bottom:4px solid #f59e0b;">
          <div style="font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:#fbbf24;margin-bottom:6px;">Membership Confirmed</div>
          <div style="font-size:24px;font-weight:800;color:#ffffff;line-height:1.2;">${libName}</div>
          ${libSub ? `<div style="font-size:12.5px;color:#cbd5e1;margin-top:6px;">${libSub}</div>` : ''}
        </td></tr>
        <tr><td style="padding:26px 28px 12px;">
          <p style="margin:0 0 8px;font-size:16px;font-weight:700;color:#0f172a;">Hello ${studentName},</p>
          <p style="margin:0;font-size:14px;line-height:1.6;color:#475569;">Welcome to <strong>${libName}</strong>! Your admission is complete and your student portal account is now active.</p>
        </td></tr>
        <tr><td style="padding:10px 28px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#fffbeb;border:1.5px solid #f59e0b;border-radius:12px;">
            <tr><td style="padding:16px 18px;">
              <div style="font-size:11.5px;font-weight:800;letter-spacing:0.9px;text-transform:uppercase;color:#b45309;margin-bottom:10px;">Student Portal Login Credentials</div>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="4" style="font-size:13.5px;color:#1e293b;">
                <tr><td style="color:#64748b;width:130px;">Student ID</td><td style="font-weight:700;font-family:Consolas,monospace;">${studentId}</td></tr>
                <tr><td style="color:#64748b;">Mobile No.</td><td style="font-weight:700;">${studentPhone}</td></tr>
                <tr><td style="color:#64748b;">Password</td><td style="font-weight:700;font-family:Consolas,monospace;">${loginPw}</td></tr>
                ${cleanUrl ? `<tr><td style="color:#64748b;">Portal Link</td><td><a href="${cleanUrl}" style="color:#4f46e5;font-weight:700;text-decoration:none;">${cleanUrl}</a></td></tr>` : ''}
              </table>
            </td></tr>
          </table>
        </td></tr>
        <tr><td style="padding:12px 28px 6px;">
          <div style="font-size:12px;font-weight:800;letter-spacing:0.8px;text-transform:uppercase;color:#475569;margin-bottom:8px;">Student Details</div>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;font-size:13.5px;">
            <tr style="background:#f8fafc;"><td style="padding:9px 14px;color:#64748b;border-bottom:1px solid #e2e8f0;width:140px;">Full Name</td><td style="padding:9px 14px;font-weight:600;color:#0f172a;border-bottom:1px solid #e2e8f0;">${studentName}</td></tr>
            <tr><td style="padding:9px 14px;color:#64748b;border-bottom:1px solid #e2e8f0;">Email</td><td style="padding:9px 14px;font-weight:600;color:#0f172a;border-bottom:1px solid #e2e8f0;">${studentEmail}</td></tr>
            <tr style="background:#f8fafc;"><td style="padding:9px 14px;color:#64748b;border-bottom:1px solid #e2e8f0;">ID Proof</td><td style="padding:9px 14px;font-weight:600;color:#0f172a;border-bottom:1px solid #e2e8f0;">${idProof}</td></tr>
            <tr><td style="padding:9px 14px;color:#64748b;">Address</td><td style="padding:9px 14px;font-weight:600;color:#0f172a;">${studentAddr}</td></tr>
          </table>
        </td></tr>
        <tr><td style="padding:12px 28px 18px;">
          <div style="font-size:12px;font-weight:800;letter-spacing:0.8px;text-transform:uppercase;color:#475569;margin-bottom:8px;">Membership Plan &amp; Receipt Summary</div>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;font-size:13.5px;">
            <tr style="background:#f8fafc;"><td style="padding:9px 14px;color:#64748b;border-bottom:1px solid #e2e8f0;width:140px;">Receipt No.</td><td style="padding:9px 14px;font-weight:700;color:#0f172a;border-bottom:1px solid #e2e8f0;">${payId} (${payDate})</td></tr>
            <tr><td style="padding:9px 14px;color:#64748b;border-bottom:1px solid #e2e8f0;">Plan Name</td><td style="padding:9px 14px;font-weight:600;color:#0f172a;border-bottom:1px solid #e2e8f0;">${planName} (${planDays})</td></tr>
            <tr style="background:#f8fafc;"><td style="padding:9px 14px;color:#64748b;border-bottom:1px solid #e2e8f0;">Time Slot</td><td style="padding:9px 14px;font-weight:600;color:#0f172a;border-bottom:1px solid #e2e8f0;">${timeSlot}</td></tr>
            <tr><td style="padding:9px 14px;color:#64748b;border-bottom:1px solid #e2e8f0;">Validity</td><td style="padding:9px 14px;font-weight:600;color:#0f172a;border-bottom:1px solid #e2e8f0;">${startDate} to ${endDate}</td></tr>
            <tr style="background:#ecfdf5;"><td style="padding:11px 14px;color:#065f46;font-weight:700;">Total Paid (${payMode})</td><td style="padding:11px 14px;font-weight:800;font-size:17px;color:#047857;">${amtPaid}</td></tr>
          </table>
          <p style="margin:12px 0 0;font-size:12.5px;color:#64748b;">Your official PDF payment receipt from <strong>${libName}</strong> is attached to this email.</p>
        </td></tr>
        <tr><td style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:16px 28px;text-align:center;font-size:12px;color:#64748b;">Happy Studying!<br /><strong style="color:#0f172a;">${libName}</strong>${ownerName ? ` &middot; ${ownerName}` : ''}</td></tr>
      </table>
    </td></tr>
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
      (f) =>
        `<tr><td style="padding:5px 0;font-size:13.5px;color:#334155;vertical-align:top;width:22px;">&#10003;</td><td style="padding:5px 0;font-size:13.5px;color:#334155;line-height:1.45;">${f}</td></tr>`
    )
    .join('');

  const subLine = [city, phone].filter(Boolean).join(' &middot; ');

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /><title>Welcome to ${plat}</title></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:'Segoe UI',Arial,sans-serif;color:#1e293b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f1f5f9;padding:28px 14px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 12px 32px rgba(15,23,42,0.08);">
        <tr><td style="background:linear-gradient(135deg,#0f172a 0%,#1e1b4b 100%);padding:26px 28px;border-bottom:4px solid #f59e0b;">
          <div style="font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:#fbbf24;margin-bottom:6px;">${plat} &middot; Account Activated</div>
          <div style="font-size:24px;font-weight:800;color:#ffffff;line-height:1.2;">${libName}</div>
          ${subLine ? `<div style="font-size:12.5px;color:#cbd5e1;margin-top:6px;">${subLine}</div>` : ''}
        </td></tr>
        <tr><td style="padding:26px 28px 12px;">
          <p style="margin:0 0 8px;font-size:16px;font-weight:700;color:#0f172a;">Hello ${ownerName},</p>
          <p style="margin:0;font-size:14px;line-height:1.6;color:#475569;">Congratulations! Your library <strong>${libName}</strong> is now live on <strong>${plat}</strong>.</p>
        </td></tr>
        <tr><td style="padding:10px 28px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#fffbeb;border:1.5px solid #f59e0b;border-radius:12px;">
            <tr><td style="padding:16px 18px;">
              <div style="font-size:11.5px;font-weight:800;letter-spacing:0.9px;text-transform:uppercase;color:#b45309;margin-bottom:10px;">Admin Portal Login Credentials</div>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="4" style="font-size:13.5px;color:#1e293b;">
                <tr><td style="color:#64748b;width:140px;">Admin Username</td><td style="font-weight:700;font-family:Consolas,monospace;">${username}</td></tr>
                <tr><td style="color:#64748b;">Password</td><td style="font-weight:700;font-family:Consolas,monospace;">${pw}</td></tr>
                <tr><td style="color:#64748b;">Student ID Prefix</td><td style="font-weight:700;font-family:Consolas,monospace;">${prefix}</td></tr>
                ${cleanUrl ? `<tr><td style="color:#64748b;">Login Link</td><td><a href="${cleanUrl}" style="color:#4f46e5;font-weight:700;text-decoration:none;">${cleanUrl}</a></td></tr>` : ''}
              </table>
            </td></tr>
          </table>
        </td></tr>
        <tr><td style="padding:12px 28px 6px;">
          <div style="font-size:12px;font-weight:800;letter-spacing:0.8px;text-transform:uppercase;color:#475569;margin-bottom:8px;">Your Subscription Plan &amp; Expiry</div>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;font-size:13.5px;">
            <tr style="background:#f8fafc;"><td style="padding:9px 14px;color:#64748b;border-bottom:1px solid #e2e8f0;width:150px;">Plan Name</td><td style="padding:9px 14px;font-weight:700;color:#0f172a;border-bottom:1px solid #e2e8f0;">${planName}</td></tr>
            <tr><td style="padding:9px 14px;color:#64748b;border-bottom:1px solid #e2e8f0;">Plan Fee / Duration</td><td style="padding:9px 14px;font-weight:600;color:#0f172a;border-bottom:1px solid #e2e8f0;">${feeText} &middot; ${daysText}</td></tr>
            <tr style="background:#f8fafc;"><td style="padding:9px 14px;color:#64748b;border-bottom:1px solid #e2e8f0;">Seat &amp; Student Limit</td><td style="padding:9px 14px;font-weight:600;color:#0f172a;border-bottom:1px solid #e2e8f0;">${maxSeats} Seats &middot; ${maxStudents} Students</td></tr>
            <tr><td style="padding:9px 14px;color:#64748b;border-bottom:1px solid #e2e8f0;">Start Date</td><td style="padding:9px 14px;font-weight:600;color:#0f172a;border-bottom:1px solid #e2e8f0;">${startDate}</td></tr>
            <tr style="background:#fef2f2;"><td style="padding:11px 14px;color:#991b1b;font-weight:700;">Expiry Date</td><td style="padding:11px 14px;font-weight:800;font-size:15px;color:#b91c1c;">${expiryDate}</td></tr>
          </table>
        </td></tr>
        <tr><td style="padding:14px 28px 20px;">
          <div style="font-size:12px;font-weight:800;letter-spacing:0.8px;text-transform:uppercase;color:#475569;margin-bottom:8px;">Features Included In Your Plan</div>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:12px 16px;">${featuresHtml}</table>
        </td></tr>
        <tr><td style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:16px 28px;text-align:center;font-size:12px;color:#64748b;line-height:1.5;">
          Need help or want to renew your plan?${cleanSupPhone ? `<br />WhatsApp / Call: <strong style="color:#0f172a;">${cleanSupPhone}</strong>` : ''}${cleanSupEmail ? ` &middot; ${cleanSupEmail}` : ''}<br />Powered by <strong style="color:#0f172a;">${plat}</strong>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

function buildOtpEmailHtml({ otp, platformName, accounts = [] }) {
  const plat = esc(platformName || 'Library ERP');
  const code = esc(otp);
  const accList = accounts
    .map((a) => `<li style="margin:3px 0;color:#334155;">${esc(a.label)}</li>`)
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /><title>Password Reset OTP</title></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:'Segoe UI',Arial,sans-serif;color:#1e293b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f1f5f9;padding:28px 14px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 12px 32px rgba(15,23,42,0.08);">
        <tr><td style="background:linear-gradient(135deg,#0f172a 0%,#1e1b4b 100%);padding:22px 26px;border-bottom:4px solid #6366f1;">
          <div style="font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:#a5b4fc;margin-bottom:4px;">${plat}</div>
          <div style="font-size:21px;font-weight:800;color:#ffffff;">Password Reset OTP</div>
        </td></tr>
        <tr><td style="padding:24px 26px;">
          <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#475569;">Use the verification code below to reset your password. This OTP is valid for <strong>10 minutes</strong>.</p>
          <div style="background:#eef2ff;border:1.5px solid #6366f1;border-radius:12px;padding:18px;text-align:center;margin:14px 0 18px;">
            <div style="font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#4338ca;margin-bottom:6px;">Your 6-Digit OTP</div>
            <div style="font-size:32px;font-weight:800;letter-spacing:8px;color:#1e1b4b;font-family:Consolas,monospace;">${code}</div>
          </div>
          ${accList ? `<div style="font-size:12.5px;color:#64748b;margin-bottom:8px;">Matching account(s):<ul style="margin:6px 0 0;padding-left:18px;">${accList}</ul></div>` : ''}
          <p style="margin:14px 0 0;font-size:12px;color:#94a3b8;">If you did not request a password reset, you can safely ignore this email.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

async function findAccountsByEmail(db, emailLower) {
  const matches = [];
  const metaDoc = await db.collection('app_meta').findOne({ _id: 'main' });
  const registry = metaDoc?.registry;

  if (registry?.superAdmin) {
    const sa = registry.superAdmin;
    if (String(sa.email || '').trim().toLowerCase() === emailLower) {
      matches.push({
        key: 'superadmin',
        role: 'superadmin',
        label: `Super Admin (${sa.username || 'superadmin'})`,
        loginId: sa.username || 'superadmin',
      });
    }
  }

  const tenantNameMap = new Map();
  for (const t of registry?.tenants || []) {
    if (!t?.id) continue;
    tenantNameMap.set(String(t.id), String(t.name || 'Library'));
    if (String(t.email || '').trim().toLowerCase() === emailLower) {
      matches.push({
        key: `admin:${t.id}`,
        role: 'admin',
        tenantId: String(t.id),
        label: `${t.name || 'Library'} · Admin (${t.adminUsername})`,
        loginId: t.adminUsername,
      });
    }
  }

  const tenantDocs = await db.collection('tenants').find({}).toArray();
  for (const doc of tenantDocs) {
    const tid = String(doc?._id || '');
    const libName = tenantNameMap.get(tid) || 'Library';
    const students = Array.isArray(doc?.data?.students) ? doc.data.students : [];
    for (const stu of students) {
      if (String(stu?.email || '').trim().toLowerCase() === emailLower) {
        matches.push({
          key: `student:${tid}:${stu.id}`,
          role: 'student',
          tenantId: tid,
          studentId: stu.id,
          label: `${stu.name || 'Student'} (${stu.uid || stu.phone}) · ${libName}`,
          loginId: stu.uid || stu.phone || emailLower,
        });
      }
    }
  }

  return { matches, registry };
}

function sendJson(res, status, data) {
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

export default async function handler(req, res) {
  const urlPath = (req.url || '/').split('?')[0];

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    res.end();
    return;
  }

  try {
    if (req.method === 'GET' && urlPath === '/api/health') {
      await connectMongo();
      const cfg = await resolveSmtpConfig();
      const mongo = getMongoStatus();
      return sendJson(res, 200, {
        ok: true,
        smtpConfigured: Boolean(cfg.host && cfg.user && cfg.pass),
        smtpEnabled: Boolean(cfg.enabled),
        mongoConfigured: mongo.configured,
        mongoConnected: mongo.connected,
        mongoDbName: mongo.dbName,
        mongoError: mongo.error || undefined,
      });
    }

    if (req.method === 'GET' && urlPath === '/api/db/bootstrap') {
      const boot = await getBootstrapData();
      if (!boot) {
        return sendJson(res, 503, {
          ok: false,
          error: getMongoStatus().error || 'MongoDB not connected',
        });
      }
      return sendJson(res, 200, { ok: true, ...boot });
    }

    if (req.method === 'POST' && urlPath === '/api/db/bootstrap') {
      const body = await readJsonBody(req);
      const seeded = await seedBootstrapData(body.registry, body.tenantsData);
      const boot = await getBootstrapData();
      return sendJson(res, 200, {
        ok: Boolean(boot),
        seeded,
        ...(boot || {}),
      });
    }

    if (req.method === 'PUT' && urlPath === '/api/db/registry') {
      const body = await readJsonBody(req);
      if (!body?.registry) {
        return sendJson(res, 400, { ok: false, error: 'Missing registry payload' });
      }
      const saved = await saveRegistryToDb(body.registry);
      if (!saved) {
        return sendJson(res, 503, {
          ok: false,
          error: getMongoStatus().error || 'MongoDB not connected',
        });
      }
      return sendJson(res, 200, { ok: true });
    }

    if (urlPath.startsWith('/api/db/tenant/')) {
      const tenantId = decodeURIComponent(urlPath.slice('/api/db/tenant/'.length)).trim();
      if (!tenantId) {
        return sendJson(res, 400, { ok: false, error: 'Missing tenant ID' });
      }

      if (req.method === 'GET') {
        const data = await getTenantFromDb(tenantId);
        return sendJson(res, 200, { ok: true, data });
      }

      if (req.method === 'PUT') {
        const body = await readJsonBody(req);
        if (!body?.state) {
          return sendJson(res, 400, { ok: false, error: 'Missing tenant state' });
        }
        const saved = await saveTenantToDb(tenantId, body.state);
        if (!saved) {
          return sendJson(res, 503, {
            ok: false,
            error: getMongoStatus().error || 'MongoDB not connected',
          });
        }
        return sendJson(res, 200, { ok: true });
      }

      if (req.method === 'DELETE') {
        const deleted = await deleteTenantFromDb(tenantId);
        if (!deleted) {
          return sendJson(res, 503, {
            ok: false,
            error: getMongoStatus().error || 'MongoDB not connected',
          });
        }
        return sendJson(res, 200, { ok: true });
      }
    }

    if (req.method === 'GET' && urlPath === '/api/smtp') {
      const cfg = await resolveSmtpConfig();
      return sendJson(res, 200, { ok: true, config: getPublicConfig(cfg) });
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
      return sendJson(res, 200, { ok: true, config: getPublicConfig(next) });
    }

    if (req.method === 'POST' && urlPath === '/api/smtp/test') {
      const body = await readJsonBody(req);
      const cfg = await resolveSmtpConfig();
      const to = String(body.to || cfg.user || '').trim();
      if (!cfg.host || !cfg.user || !cfg.pass) {
        return sendJson(res, 400, {
          ok: false,
          error: 'Please save SMTP host, email and app password first.',
        });
      }
      if (!to || !to.includes('@')) {
        return sendJson(res, 400, { ok: false, error: 'Enter a valid test recipient email.' });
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
      return sendJson(res, 200, { ok: true, message: `Test email sent to ${to}` });
    }

    if (req.method === 'POST' && urlPath === '/api/email/welcome') {
      const body = await readJsonBody(req);
      const cfg = await resolveSmtpConfig();
      if (!cfg.enabled) {
        return sendJson(res, 400, {
          ok: false,
          code: 'SMTP_DISABLED',
          error: 'Welcome email is disabled in Super Admin → Profile → Email (SMTP).',
        });
      }
      if (!cfg.host || !cfg.user || !cfg.pass) {
        return sendJson(res, 400, {
          ok: false,
          code: 'SMTP_NOT_CONFIGURED',
          error: 'SMTP not configured yet. Set it up in Super Admin → Profile → Email (SMTP).',
        });
      }
      const { student, library, plan, pay, portalUrl, pdfBase64, pdfFileName } = body;
      const recipient = String(student?.email || '').trim();
      if (!recipient || !recipient.includes('@')) {
        return sendJson(res, 400, { ok: false, error: 'Student email address is invalid.' });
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

      return sendJson(res, 200, { ok: true, messageId: info.messageId, to: recipient });
    }

    if (req.method === 'POST' && urlPath === '/api/email/tenant-welcome') {
      const body = await readJsonBody(req);
      const cfg = await resolveSmtpConfig();
      if (!cfg.enabled) {
        return sendJson(res, 400, {
          ok: false,
          code: 'SMTP_DISABLED',
          error: 'Email is disabled in Super Admin → Profile → Email & SMTP Settings.',
        });
      }
      if (!cfg.host || !cfg.user || !cfg.pass) {
        return sendJson(res, 400, {
          ok: false,
          code: 'SMTP_NOT_CONFIGURED',
          error: 'SMTP not configured yet.',
        });
      }
      const { tenant, plan, durationDays, platformName, supportPhone, supportEmail, portalUrl } = body;
      const recipient = String(tenant?.email || '').trim();
      if (!recipient || !recipient.includes('@')) {
        return sendJson(res, 400, { ok: false, error: 'Library owner email address is invalid.' });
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

      return sendJson(res, 200, { ok: true, messageId: info.messageId, to: recipient });
    }

    if (req.method === 'POST' && urlPath === '/api/auth/forgot-password') {
      const body = await readJsonBody(req);
      const emailLower = String(body?.email || '').trim().toLowerCase();
      if (!emailLower || !emailLower.includes('@')) {
        return sendJson(res, 400, { ok: false, error: 'Enter a valid email address.' });
      }

      const db = await connectMongo();
      if (!db) {
        return sendJson(res, 503, {
          ok: false,
          error: getMongoStatus().error || 'Database unavailable right now.',
        });
      }

      const { matches, registry } = await findAccountsByEmail(db, emailLower);
      if (matches.length === 0) {
        return sendJson(res, 404, {
          ok: false,
          error: 'No account found with this email address.',
        });
      }

      const cfg = await resolveSmtpConfig();
      if (!cfg.host || !cfg.user || !cfg.pass) {
        return sendJson(res, 400, {
          ok: false,
          error: 'Email (SMTP) is not configured yet. Contact support.',
        });
      }

      const otp = String(crypto.randomInt(100000, 1000000));
      const expiresAt = Date.now() + 10 * 60 * 1000;
      await db.collection('password_resets').updateOne(
        { _id: emailLower },
        {
          $set: {
            otp,
            expiresAt,
            attempts: 0,
            verified: false,
            matches,
            createdAt: new Date(),
          },
        },
        { upsert: true }
      );

      const plat = String(registry?.platformName || cfg.fromName || 'Library ERP').trim();
      const fromAddr = cfg.fromEmail || cfg.user;
      const transporter = createTransporter(cfg);
      await transporter.sendMail({
        from: `"${plat}" <${fromAddr}>`,
        to: emailLower,
        subject: `${plat} - Password Reset OTP (${otp})`,
        text: `Your ${plat} password reset OTP is ${otp}. It is valid for 10 minutes.`,
        html: buildOtpEmailHtml({ otp, platformName: plat, accounts: matches }),
      });

      return sendJson(res, 200, {
        ok: true,
        message: `OTP sent to ${emailLower}`,
        accounts: matches.map((m) => ({ key: m.key, label: m.label, role: m.role })),
      });
    }

    if (req.method === 'POST' && urlPath === '/api/auth/verify-otp') {
      const body = await readJsonBody(req);
      const emailLower = String(body?.email || '').trim().toLowerCase();
      const otp = String(body?.otp || '').trim();
      if (!emailLower || !/^\d{6}$/.test(otp)) {
        return sendJson(res, 400, { ok: false, error: 'Enter the 6-digit OTP.' });
      }

      const db = await connectMongo();
      if (!db) {
        return sendJson(res, 503, {
          ok: false,
          error: getMongoStatus().error || 'Database unavailable right now.',
        });
      }

      const doc = await db.collection('password_resets').findOne({ _id: emailLower });
      if (!doc) {
        return sendJson(res, 400, { ok: false, error: 'No OTP request found. Please resend OTP.' });
      }
      if (Date.now() > Number(doc.expiresAt || 0)) {
        return sendJson(res, 400, { ok: false, error: 'OTP expired. Please request a new OTP.' });
      }
      if (Number(doc.attempts || 0) >= 5) {
        return sendJson(res, 429, { ok: false, error: 'Too many wrong attempts. Please resend OTP.' });
      }
      if (otp !== String(doc.otp)) {
        await db.collection('password_resets').updateOne(
          { _id: emailLower },
          { $inc: { attempts: 1 } }
        );
        return sendJson(res, 400, { ok: false, error: 'Wrong OTP. Please check your email.' });
      }

      await db.collection('password_resets').updateOne(
        { _id: emailLower },
        { $set: { verified: true, verifiedAt: Date.now() } }
      );

      const matches = Array.isArray(doc.matches) ? doc.matches : [];
      return sendJson(res, 200, {
        ok: true,
        accounts: matches.map((m) => ({
          key: m.key,
          label: m.label,
          role: m.role,
          loginId: m.loginId,
        })),
      });
    }

    if (req.method === 'POST' && urlPath === '/api/auth/reset-password') {
      const body = await readJsonBody(req);
      const emailLower = String(body?.email || '').trim().toLowerCase();
      const otp = String(body?.otp || '').trim();
      const newPassword = String(body?.newPassword || '').trim();
      const accountKey = String(body?.accountKey || '').trim();

      if (!emailLower || !/^\d{6}$/.test(otp)) {
        return sendJson(res, 400, { ok: false, error: 'Invalid OTP verification.' });
      }
      if (newPassword.length < 4) {
        return sendJson(res, 400, {
          ok: false,
          error: 'New password must be at least 4 characters.',
        });
      }

      const db = await connectMongo();
      if (!db) {
        return sendJson(res, 503, {
          ok: false,
          error: getMongoStatus().error || 'Database unavailable right now.',
        });
      }

      const doc = await db.collection('password_resets').findOne({ _id: emailLower });
      if (!doc || !doc.verified || otp !== String(doc.otp)) {
        return sendJson(res, 400, { ok: false, error: 'OTP verification required.' });
      }
      if (Date.now() > Number(doc.expiresAt || 0)) {
        return sendJson(res, 400, { ok: false, error: 'OTP expired. Please request a new OTP.' });
      }

      const matches = Array.isArray(doc.matches) ? doc.matches : [];
      const target =
        (accountKey && matches.find((m) => m.key === accountKey)) || matches[0];
      if (!target) {
        return sendJson(res, 404, { ok: false, error: 'Target account not found.' });
      }

      if (target.role === 'superadmin') {
        const metaDoc = await db.collection('app_meta').findOne({ _id: 'main' });
        if (metaDoc?.registry?.superAdmin) {
          const nextReg = {
            ...metaDoc.registry,
            superAdmin: { ...metaDoc.registry.superAdmin, pw: newPassword },
          };
          await saveRegistryToDb(nextReg);
        }
      } else if (target.role === 'admin') {
        const metaDoc = await db.collection('app_meta').findOne({ _id: 'main' });
        if (metaDoc?.registry) {
          const nextReg = {
            ...metaDoc.registry,
            tenants: (metaDoc.registry.tenants || []).map((t) =>
              String(t.id) === String(target.tenantId)
                ? { ...t, adminPw: newPassword }
                : t
            ),
          };
          await saveRegistryToDb(nextReg);
        }
        const tData = await getTenantFromDb(target.tenantId);
        if (tData) {
          await saveTenantToDb(target.tenantId, { ...tData, adminPw: newPassword });
        }
      } else if (target.role === 'student') {
        const tData = await getTenantFromDb(target.tenantId);
        if (!tData || !Array.isArray(tData.students)) {
          return sendJson(res, 404, { ok: false, error: 'Student record not found.' });
        }
        const nextStudents = tData.students.map((stu) =>
          stu.id === target.studentId ? { ...stu, pw: newPassword } : stu
        );
        await saveTenantToDb(target.tenantId, { ...tData, students: nextStudents });
      }

      await db.collection('password_resets').deleteOne({ _id: emailLower });

      return sendJson(res, 200, {
        ok: true,
        message: 'Password updated successfully! You can now sign in.',
        loginId: target.loginId || emailLower,
      });
    }

    return sendJson(res, 404, { ok: false, error: 'Not found' });
  } catch (err) {
    console.error('[API Error]', err);
    return sendJson(res, 500, {
      ok: false,
      error: err?.message || 'Failed to process request',
    });
  }
}
