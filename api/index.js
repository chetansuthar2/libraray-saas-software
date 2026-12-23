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

function isPasswordHashed(val) {
  return String(val || '').startsWith('scrypt$');
}

function hashPassword(plain) {
  const raw = String(plain || '');
  if (!raw) return '';
  if (isPasswordHashed(raw)) return raw;
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(raw, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPassword(plain, stored) {
  const s = String(stored || '');
  const p = String(plain || '');
  if (!s || !p) return false;
  if (!isPasswordHashed(s)) {
    const ha = crypto.createHash('sha256').update(p).digest();
    const hb = crypto.createHash('sha256').update(s).digest();
    return crypto.timingSafeEqual(ha, hb);
  }
  const parts = s.split('$');
  if (parts.length !== 3) return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(p, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function prepareRegistryWithHashes(registry, existingRegistry = null) {
  if (!registry) return registry;
  const prevSaPw = existingRegistry?.superAdmin?.pw || '';
  const nextSaPwRaw = registry.superAdmin?.pw;
  const resolvedSaPw = nextSaPwRaw ? hashPassword(nextSaPwRaw) : hashPassword(prevSaPw);

  const prevTenantMap = new Map(
    (existingRegistry?.tenants || []).map((t) => [String(t.id), t])
  );
  const tenants = (registry.tenants || []).map((t) => {
    const prevT = prevTenantMap.get(String(t.id));
    const resolvedAdminPw = t.adminPw
      ? hashPassword(t.adminPw)
      : hashPassword(prevT?.adminPw || '');
    return { ...t, adminPw: resolvedAdminPw };
  });

  return {
    ...registry,
    superAdmin: {
      ...(registry.superAdmin || {}),
      pw: resolvedSaPw,
    },
    tenants,
  };
}

function prepareTenantWithHashes(tenantState, existingTenantState = null, fallbackAdminPw = '') {
  if (!tenantState) return tenantState;
  const resolvedAdminPw = tenantState.adminPw
    ? hashPassword(tenantState.adminPw)
    : hashPassword(existingTenantState?.adminPw || fallbackAdminPw || '');

  const prevStuMap = new Map(
    (existingTenantState?.students || []).map((s) => [s.id, s])
  );
  const students = (tenantState.students || []).map((s) => {
    const prevS = prevStuMap.get(s.id);
    const resolvedStuPw = s.pw ? hashPassword(s.pw) : hashPassword(prevS?.pw || '');
    return { ...s, pw: resolvedStuPw };
  });

  return {
    ...tenantState,
    adminPw: resolvedAdminPw,
    students,
  };
}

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

  let registry = metaDoc.registry;
  const tenantDocs = await db.collection('tenants').find({}).toArray();
  const tenantsData = {};
  for (const doc of tenantDocs) {
    if (doc?._id && doc.data) {
      tenantsData[String(doc._id)] = { ...doc.data, sess: null };
    }
  }

  // Auto-migrate any legacy plaintext passwords in MongoDB to scrypt hashes
  const needsRegHash =
    (registry.superAdmin?.pw && !isPasswordHashed(registry.superAdmin.pw)) ||
    (registry.tenants || []).some((t) => t.adminPw && !isPasswordHashed(t.adminPw));
  if (needsRegHash) {
    registry = prepareRegistryWithHashes(registry, null);
    await db.collection('app_meta').updateOne(
      { _id: 'main' },
      { $set: { registry, updatedAt: new Date() } },
      { upsert: true }
    );
    await syncAccountCollectionsFromRegistry(db, registry);
  }

  const tenantNameMap = new Map(
    (registry.tenants || []).map((t) => [String(t.id), String(t.name || '')])
  );
  const tenantPwMap = new Map(
    (registry.tenants || []).map((t) => [String(t.id), String(t.adminPw || '')])
  );
  for (const [tid, tData] of Object.entries(tenantsData)) {
    const needsTenantHash =
      (tData.adminPw && !isPasswordHashed(tData.adminPw)) ||
      (tData.students || []).some((s) => s.pw && !isPasswordHashed(s.pw));
    if (needsTenantHash) {
      const hashed = prepareTenantWithHashes(tData, null, tenantPwMap.get(tid) || '');
      tenantsData[tid] = hashed;
      await db.collection('tenants').updateOne(
        { _id: tid },
        { $set: { data: { ...hashed, sess: null }, updatedAt: new Date() } },
        { upsert: true }
      );
      await syncStudentCollectionForTenant(db, tid, hashed, tenantNameMap.get(tid) || '');
    }
  }

  // Ensure superadmins, admins, and students collections are populated
  const hasSuperAdmin = await db.collection('superadmins').findOne({ _id: 'main' });
  if (!hasSuperAdmin) {
    await syncAccountCollectionsFromRegistry(db, registry);
    for (const [tid, tData] of Object.entries(tenantsData)) {
      await syncStudentCollectionForTenant(db, tid, tData, tenantNameMap.get(tid) || '');
    }
  }

  return { initialized: true, registry, tenantsData };
}

async function seedBootstrapData(registry, tenantsData = {}) {
  const db = await connectMongo();
  if (!db || !registry) return false;

  const existing = await db.collection('app_meta').findOne({ _id: 'main' });
  if (existing?.registry) return false;

  const hashedReg = prepareRegistryWithHashes(registry, null);
  const now = new Date();
  await db.collection('app_meta').updateOne(
    { _id: 'main' },
    { $set: { registry: hashedReg, updatedAt: now } },
    { upsert: true }
  );
  await syncAccountCollectionsFromRegistry(db, hashedReg);

  const tenantNameMap = new Map(
    (hashedReg.tenants || []).map((t) => [String(t.id), String(t.name || '')])
  );
  const tenantPwMap = new Map(
    (hashedReg.tenants || []).map((t) => [String(t.id), String(t.adminPw || '')])
  );
  for (const [tenantId, data] of Object.entries(tenantsData || {})) {
    if (!tenantId || !data) continue;
    const hashedData = prepareTenantWithHashes(
      data,
      null,
      tenantPwMap.get(String(tenantId)) || ''
    );
    await db.collection('tenants').updateOne(
      { _id: String(tenantId) },
      { $set: { data: { ...hashedData, sess: null }, updatedAt: now } },
      { upsert: true }
    );
    await syncStudentCollectionForTenant(
      db,
      String(tenantId),
      hashedData,
      tenantNameMap.get(String(tenantId)) || ''
    );
  }
  return true;
}

async function saveRegistryToDb(registry) {
  const db = await connectMongo();
  if (!db || !registry) return false;
  const existingDoc = await db.collection('app_meta').findOne({ _id: 'main' });
  const hashedReg = prepareRegistryWithHashes(registry, existingDoc?.registry || null);
  await db.collection('app_meta').updateOne(
    { _id: 'main' },
    { $set: { registry: hashedReg, updatedAt: new Date() } },
    { upsert: true }
  );
  await syncAccountCollectionsFromRegistry(db, hashedReg);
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
  const tid = String(tenantId);
  const existingDoc = await db.collection('tenants').findOne({ _id: tid });
  const metaDoc = await db.collection('app_meta').findOne({ _id: 'main' });
  const tenantMeta = (metaDoc?.registry?.tenants || []).find(
    (t) => String(t.id) === tid
  );
  const hashedState = prepareTenantWithHashes(
    tenantState,
    existingDoc?.data || null,
    tenantMeta?.adminPw || ''
  );
  await db.collection('tenants').updateOne(
    { _id: tid },
    { $set: { data: { ...hashedState, sess: null }, updatedAt: new Date() } },
    { upsert: true }
  );
  await syncStudentCollectionForTenant(db, tid, hashedState, tenantMeta?.name || '');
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

const AUTH_COOKIE = 'lib_auth_token';

function getAuthSecret() {
  loadLocalEnvIfNeeded();
  const explicit = String(process.env.AUTH_SECRET || '').trim();
  if (explicit) return explicit;
  const seed = String(process.env.MONGODB_URI || 'libraone-local-secret');
  return crypto.createHmac('sha256', 'libraone-auth-key-v1').update(seed).digest('hex');
}

function safeCompare(a, b) {
  const ha = crypto.createHash('sha256').update(String(a ?? '')).digest();
  const hb = crypto.createHash('sha256').update(String(b ?? '')).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function signAuthToken(payload, ttlMs) {
  const secret = getAuthSecret();
  const data = {
    ...payload,
    iat: Date.now(),
    exp: Date.now() + ttlMs,
  };
  const bodyB64 = Buffer.from(JSON.stringify(data), 'utf8').toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', secret)
    .update(bodyB64)
    .digest('base64url');
  return `${bodyB64}.${sigB64}`;
}

function parseCookies(req) {
  const out = {};
  const raw = String(req?.headers?.cookie || '');
  if (!raw) return out;
  for (const part of raw.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function verifyAuthToken(req) {
  try {
    const cookies = parseCookies(req);
    const token = cookies[AUTH_COOKIE];
    if (!token || !token.includes('.')) return null;
    const [bodyB64, sigB64] = token.split('.');
    if (!bodyB64 || !sigB64) return null;

    const expectedSig = crypto
      .createHmac('sha256', getAuthSecret())
      .update(bodyB64)
      .digest('base64url');
    const a = Buffer.from(sigB64);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

    const payload = JSON.parse(Buffer.from(bodyB64, 'base64url').toString('utf8'));
    if (!payload || !payload.role || Date.now() > Number(payload.exp || 0)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

function makeAuthCookieHeader(req, token, maxAgeSec) {
  const isHttps =
    String(req?.headers?.['x-forwarded-proto'] || '').toLowerCase() === 'https' ||
    Boolean(process.env.VERCEL);
  const securePart = isHttps ? '; Secure' : '';
  return `${AUTH_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${securePart}`;
}

function getClientIp(req) {
  const fwd = String(req?.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
  return fwd || String(req?.socket?.remoteAddress || 'unknown');
}

async function checkRateLimit(db, bucketKey, maxAttempts, windowMs) {
  if (!db) return { allowed: true };
  const now = Date.now();
  const col = db.collection('rate_limits');
  const existing = await col.findOne({ _id: String(bucketKey) });
  if (!existing || now > Number(existing.resetAt || 0)) {
    await col.updateOne(
      { _id: String(bucketKey) },
      { $set: { count: 1, resetAt: now + windowMs } },
      { upsert: true }
    );
    return { allowed: true, remaining: maxAttempts - 1 };
  }
  const nextCount = Number(existing.count || 0) + 1;
  if (nextCount > maxAttempts) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((Number(existing.resetAt) - now) / 1000)),
    };
  }
  await col.updateOne(
    { _id: String(bucketKey) },
    { $set: { count: nextCount } }
  );
  return { allowed: true, remaining: Math.max(0, maxAttempts - nextCount) };
}

async function clearRateLimit(db, bucketKey) {
  if (!db) return;
  await db.collection('rate_limits').deleteOne({ _id: String(bucketKey) }).catch(() => {});
}

function getTenantEffStatus(tenant) {
  if (!tenant || tenant.status === 'suspended') return 'suspended';
  if (tenant.expiresAt) {
    const todayStr = new Date().toISOString().slice(0, 10);
    if (String(tenant.expiresAt) < todayStr) return 'expired';
  }
  return 'active';
}

function sanitizeTenantForStudent(tenantData, studentId) {
  if (!tenantData) return null;
  const students = (Array.isArray(tenantData.students) ? tenantData.students : []).map((s) => {
    if (s.id === studentId) {
      return { ...s, pw: '' };
    }
    return {
      id: s.id,
      seat: s.seat || '',
      plan: s.plan,
      timeSlot: s.timeSlot || '',
      end: s.end || '',
      name: 'Member',
    };
  });

  const att = (Array.isArray(tenantData.att) ? tenantData.att : [])
    .filter((x) => x && (x.sid === studentId || !x.out))
    .map((x) =>
      x.sid === studentId
        ? x
        : { sid: x.sid, seat: x.seat, out: null }
    );

  return {
    ...tenantData,
    adminPw: '',
    students,
    att,
    pays: (Array.isArray(tenantData.pays) ? tenantData.pays : []).filter(
      (p) => p.sid === studentId
    ),
    comps: (Array.isArray(tenantData.comps) ? tenantData.comps : []).filter(
      (c) => c.sid === studentId
    ),
    notifications: (Array.isArray(tenantData.notifications)
      ? tenantData.notifications
      : []
    ).filter((n) => n.recipientRole === 'student' && n.sid === studentId),
    walkins: [],
    enquiries: [],
  };
}

function stripTenantSecretsForAdmin(tenantData) {
  if (!tenantData) return null;
  return {
    ...tenantData,
    adminPw: '',
    students: (Array.isArray(tenantData.students) ? tenantData.students : []).map((s) => ({
      ...s,
      pw: '',
    })),
  };
}

function scopeBootstrapForAuth(boot, auth) {
  if (!boot?.initialized || !boot.registry) {
    return { initialized: false, registry: null, tenantsData: {} };
  }
  if (auth.role === 'superadmin') {
    const safeTenantsData = {};
    for (const [tid, tData] of Object.entries(boot.tenantsData || {})) {
      safeTenantsData[tid] = stripTenantSecretsForAdmin(tData);
    }
    return {
      initialized: true,
      registry: {
        ...boot.registry,
        superAdmin: { ...(boot.registry.superAdmin || {}), pw: '' },
        tenants: (boot.registry.tenants || []).map((t) => ({ ...t, adminPw: '' })),
      },
      tenantsData: safeTenantsData,
    };
  }
  const myTenant = (boot.registry.tenants || []).find(
    (t) => String(t.id) === String(auth.tenantId)
  );
  if (!myTenant) {
    return { initialized: true, registry: null, tenantsData: {} };
  }
  if (auth.role === 'admin') {
    return {
      initialized: true,
      registry: {
        platformName: boot.registry.platformName || 'Library ERP',
        supportPhone: boot.registry.supportPhone || '',
        superAdmin: { username: 'superadmin', pw: '', name: 'Main Admin' },
        saasPlans: boot.registry.saasPlans || [],
        tenants: [{ ...myTenant, adminPw: '' }],
        saasPayments: [],
        spid: 1,
      },
      tenantsData: {
        [myTenant.id]: stripTenantSecretsForAdmin(boot.tenantsData?.[myTenant.id] || null),
      },
    };
  }
  if (auth.role === 'student') {
    const safeTenant = {
      id: myTenant.id,
      name: myTenant.name,
      slug: myTenant.slug,
      ownerName: myTenant.ownerName,
      phone: myTenant.phone,
      city: myTenant.city,
      studentPrefix: myTenant.studentPrefix,
      status: myTenant.status,
      expiresAt: myTenant.expiresAt,
    };
    const rawTenant = boot.tenantsData?.[myTenant.id] || null;
    return {
      initialized: true,
      registry: {
        platformName: boot.registry.platformName || 'Library ERP',
        supportPhone: boot.registry.supportPhone || '',
        superAdmin: { username: 'superadmin', pw: '', name: 'Main Admin' },
        saasPlans: [],
        tenants: [safeTenant],
        saasPayments: [],
        spid: 1,
      },
      tenantsData: {
        [myTenant.id]: sanitizeTenantForStudent(rawTenant, auth.id),
      },
    };
  }
  return { initialized: false, registry: null, tenantsData: {} };
}

function buildSecurityHeaders(req, extra = {}) {
  const origin = String(req?.headers?.origin || '').trim();
  const host = String(req?.headers?.host || '').trim();
  let allowOrigin = '';
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) allowOrigin = origin;
    } catch {
      // ignore invalid origin
    }
  }
  const headers = {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Cache-Control': 'no-store, no-cache, must-revalidate',
    ...extra,
  };
  if (allowOrigin) {
    headers['Access-Control-Allow-Origin'] = allowOrigin;
    headers['Access-Control-Allow-Credentials'] = 'true';
    headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, DELETE, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Content-Type';
    headers['Vary'] = 'Origin';
  }
  return headers;
}

function sendJson(res, status, data, req = null, extraHeaders = {}) {
  const payload = JSON.stringify(data);
  res.writeHead(
    status,
    buildSecurityHeaders(req, {
      'Content-Type': 'application/json; charset=utf-8',
      ...extraHeaders,
    })
  );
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
    res.writeHead(204, buildSecurityHeaders(req));
    res.end();
    return;
  }

  try {
    if (req.method === 'GET' && urlPath === '/api/health') {
      await connectMongo();
      const cfg = await resolveSmtpConfig();
      const mongo = getMongoStatus();
      return sendJson(
        res,
        200,
        {
          ok: true,
          smtpConfigured: Boolean(cfg.host && cfg.user && cfg.pass),
          smtpEnabled: Boolean(cfg.enabled),
          mongoConfigured: mongo.configured,
          mongoConnected: mongo.connected,
          mongoDbName: mongo.dbName,
        },
        req
      );
    }

    if (req.method === 'GET' && urlPath === '/api/db/public') {
      const boot = await getBootstrapData();
      if (!boot?.initialized || !boot.registry) {
        return sendJson(res, 200, { ok: true, freeSeatsCount: 0 }, req);
      }
      const firstTenant = (boot.registry.tenants || [])[0];
      const firstData = firstTenant ? boot.tenantsData?.[firstTenant.id] : null;
      const totalSeats = Array.isArray(firstData?.seats) ? firstData.seats.length : 0;
      const occupied = new Set(
        (Array.isArray(firstData?.att) ? firstData.att : [])
          .filter((x) => !x.out && x.seat)
          .map((x) => x.seat)
      ).size;
      return sendJson(
        res,
        200,
        { ok: true, freeSeatsCount: Math.max(0, totalSeats - occupied) },
        req
      );
    }

    if (req.method === 'POST' && urlPath === '/api/auth/logout') {
      return sendJson(
        res,
        200,
        { ok: true },
        req,
        { 'Set-Cookie': makeAuthCookieHeader(req, '', 0) }
      );
    }

    if (req.method === 'POST' && urlPath === '/api/auth/login') {
      const body = await readJsonBody(req);
      const u = String(body?.identifier || body?.username || '').trim();
      const w = String(body?.password || '');
      const roleOverride = body?.roleOverride ? String(body.roleOverride) : '';
      if (!u || !w) {
        return sendJson(res, 400, { ok: false, error: 'Enter ID / email and password.' }, req);
      }

      const db = await connectMongo();
      if (!db) {
        return sendJson(res, 503, { ok: false, error: 'Database unavailable.' }, req);
      }

      const ip = getClientIp(req);
      const uLower = u.toLowerCase();
      const rlIp = await checkRateLimit(db, `login:ip:${ip}`, 20, 15 * 60 * 1000);
      const rlUser = await checkRateLimit(db, `login:user:${ip}:${uLower}`, 10, 15 * 60 * 1000);
      if (!rlIp.allowed || !rlUser.allowed) {
        return sendJson(
          res,
          429,
          { ok: false, error: 'Too many failed login attempts. Please wait a few minutes.' },
          req
        );
      }

      const boot = await getBootstrapData();
      if (!boot?.initialized || !boot.registry) {
        return sendJson(res, 401, { ok: false, error: 'Wrong ID, email or password.' }, req);
      }

      const reg = boot.registry;
      const matchesSuperAdmin = (saObj) => {
        if (!saObj || !verifyPassword(w, saObj.pw)) return false;
        const uname = String(saObj.username || 'superadmin').trim().toLowerCase();
        const uemail = String(saObj.email || '').trim().toLowerCase();
        return uLower === uname || (Boolean(uemail) && uLower === uemail);
      };
      const matchesAdmin = (t) => {
        if (!t || !verifyPassword(w, t.adminPw)) return false;
        const uname = String(t.adminUsername || '').trim().toLowerCase();
        const temail = String(t.email || '').trim().toLowerCase();
        return (
          uLower === uname ||
          String(t.phone || '').trim() === u ||
          (Boolean(temail) && uLower === temail)
        );
      };

      let matchedSession = null;

      if (!roleOverride && matchesSuperAdmin(reg.superAdmin)) {
        matchedSession = { role: 'superadmin' };
      }

      if (!matchedSession) {
        const matchedAdmin = (reg.tenants || []).find((t) => matchesAdmin(t));
        if (matchedAdmin && (!roleOverride || roleOverride === 'admin')) {
          const eff = getTenantEffStatus(matchedAdmin);
          if (eff === 'suspended') {
            return sendJson(
              res,
              403,
              {
                ok: false,
                error: `Admin account is blocked for ${matchedAdmin.name}. Contact Main Admin (${reg.supportPhone || ''}).`,
              },
              req
            );
          }
          if (eff === 'expired') {
            return sendJson(
              res,
              403,
              {
                ok: false,
                error: `Subscription expired for ${matchedAdmin.name}. Contact Main Admin (${reg.supportPhone || ''}).`,
              },
              req
            );
          }
          matchedSession = { role: 'admin', tenantId: matchedAdmin.id };
        }
      }

      if (!matchedSession && roleOverride !== 'admin') {
        for (const tenant of reg.tenants || []) {
          const tData = boot.tenantsData?.[tenant.id];
          const stu = (Array.isArray(tData?.students) ? tData.students : []).find(
            (s) =>
              (String(s.uid || '').trim().toLowerCase() === uLower ||
                String(s.phone || '').trim() === u ||
                (s.email && String(s.email).trim().toLowerCase() === uLower)) &&
              verifyPassword(w, s.pw)
          );
          if (stu) {
            matchedSession = {
              role: 'student',
              tenantId: tenant.id,
              id: stu.id,
              uid: stu.uid,
              phone: stu.phone,
            };
            break;
          }
        }
      }

      if (!matchedSession) {
        return sendJson(res, 401, { ok: false, error: 'Wrong ID, email or password.' }, req);
      }

      await clearRateLimit(db, `login:user:${ip}:${uLower}`);
      const ttlMs =
        matchedSession.role === 'student'
          ? 365 * 24 * 60 * 60 * 1000
          : 30 * 24 * 60 * 60 * 1000;
      const token = signAuthToken(matchedSession, ttlMs);
      const scoped = scopeBootstrapForAuth(boot, matchedSession);

      return sendJson(
        res,
        200,
        {
          ok: true,
          session: matchedSession,
          ...scoped,
        },
        req,
        { 'Set-Cookie': makeAuthCookieHeader(req, token, Math.floor(ttlMs / 1000)) }
      );
    }

    if (req.method === 'GET' && urlPath === '/api/db/bootstrap') {
      const auth = verifyAuthToken(req);
      if (!auth) {
        return sendJson(res, 401, { ok: false, error: 'Authentication required.' }, req);
      }
      const boot = await getBootstrapData();
      if (!boot) {
        return sendJson(res, 503, { ok: false, error: 'Database unavailable.' }, req);
      }
      const scoped = scopeBootstrapForAuth(boot, auth);
      return sendJson(res, 200, { ok: true, session: auth, ...scoped }, req);
    }

    if (req.method === 'POST' && urlPath === '/api/db/bootstrap') {
      const body = await readJsonBody(req);
      const existing = await getBootstrapData();
      if (existing?.initialized) {
        return sendJson(res, 403, { ok: false, error: 'Already initialized.' }, req);
      }
      const seeded = await seedBootstrapData(body.registry, body.tenantsData);
      return sendJson(res, 200, { ok: Boolean(seeded), seeded }, req);
    }

    if (req.method === 'PUT' && urlPath === '/api/db/registry') {
      const auth = verifyAuthToken(req);
      if (!auth || auth.role !== 'superadmin') {
        return sendJson(res, 403, { ok: false, error: 'Super Admin access required.' }, req);
      }
      const body = await readJsonBody(req);
      if (!body?.registry || typeof body.registry !== 'object') {
        return sendJson(res, 400, { ok: false, error: 'Missing registry payload' }, req);
      }
      const saved = await saveRegistryToDb(body.registry);
      if (!saved) {
        return sendJson(res, 503, { ok: false, error: 'Database unavailable.' }, req);
      }
      return sendJson(res, 200, { ok: true }, req);
    }

    if (req.method === 'POST' && urlPath === '/api/auth/change-password') {
      const auth = verifyAuthToken(req);
      if (!auth || (auth.role !== 'superadmin' && auth.role !== 'admin')) {
        return sendJson(res, 403, { ok: false, error: 'Authentication required.' }, req);
      }
      const body = await readJsonBody(req);
      const curPw = String(body?.currentPassword || '');
      const newPw = String(body?.newPassword || '').trim();
      if (!curPw) {
        return sendJson(res, 400, { ok: false, error: 'Enter your current password.' }, req);
      }
      if (newPw.length < 4) {
        return sendJson(res, 400, { ok: false, error: 'New password must be at least 4 characters.' }, req);
      }

      const boot = await getBootstrapData();
      const reg = boot?.registry;
      if (!reg) {
        return sendJson(res, 503, { ok: false, error: 'Database unavailable.' }, req);
      }

      if (auth.role === 'superadmin') {
        if (!verifyPassword(curPw, reg.superAdmin?.pw || '')) {
          return sendJson(res, 400, { ok: false, error: 'Current password is incorrect.' }, req);
        }
        const hashed = hashPassword(newPw);
        await saveRegistryToDb({
          ...reg,
          superAdmin: { ...(reg.superAdmin || {}), pw: hashed },
        });
        return sendJson(res, 200, { ok: true }, req);
      }

      const targetTenant = (reg.tenants || []).find(
        (t) => String(t.id) === String(auth.tenantId)
      );
      if (!targetTenant) {
        return sendJson(res, 404, { ok: false, error: 'Library not found.' }, req);
      }
      if (!verifyPassword(curPw, targetTenant.adminPw || '')) {
        return sendJson(res, 400, { ok: false, error: 'Current password is incorrect.' }, req);
      }
      const hashed = hashPassword(newPw);
      await saveRegistryToDb({
        ...reg,
        tenants: (reg.tenants || []).map((t) =>
          String(t.id) === String(auth.tenantId) ? { ...t, adminPw: hashed } : t
        ),
      });
      const tData = await getTenantFromDb(auth.tenantId);
      if (tData) {
        await saveTenantToDb(auth.tenantId, { ...tData, adminPw: hashed });
      }
      return sendJson(res, 200, { ok: true }, req);
    }

    if (req.method === 'PUT' && urlPath === '/api/admin/profile') {
      const auth = verifyAuthToken(req);
      if (!auth || (auth.role !== 'admin' && auth.role !== 'superadmin')) {
        return sendJson(res, 403, { ok: false, error: 'Admin access required.' }, req);
      }
      const body = await readJsonBody(req);
      const targetId = auth.role === 'admin' ? String(auth.tenantId) : String(body?.tenantId || '');
      if (!targetId) {
        return sendJson(res, 400, { ok: false, error: 'Missing tenant ID' }, req);
      }
      const boot = await getBootstrapData();
      const reg = boot?.registry;
      const existing = (reg?.tenants || []).find((t) => String(t.id) === targetId);
      if (!existing) {
        return sendJson(res, 404, { ok: false, error: 'Library not found.' }, req);
      }
      const updates = body?.updates || {};
      const nextUser =
        updates.adminUsername !== undefined
          ? String(updates.adminUsername).trim().toLowerCase()
          : existing.adminUsername;
      if (
        nextUser.length < 3 ||
        nextUser === String(reg.superAdmin?.username || 'superadmin').toLowerCase() ||
        (reg.tenants || []).some(
          (t) => String(t.id) !== targetId && String(t.adminUsername || '').toLowerCase() === nextUser
        )
      ) {
        return sendJson(res, 400, { ok: false, error: 'Admin username invalid or already taken.' }, req);
      }
      const safePatch = {
        name: updates.name !== undefined ? String(updates.name).trim() : existing.name,
        ownerName: updates.ownerName !== undefined ? String(updates.ownerName).trim() : existing.ownerName,
        phone: updates.phone !== undefined ? String(updates.phone).trim() : existing.phone,
        city: updates.city !== undefined ? String(updates.city).trim() : existing.city,
        email: updates.email !== undefined ? String(updates.email).trim() : existing.email,
        adminUsername: nextUser,
        adminPw:
          updates.adminPw !== undefined && String(updates.adminPw).trim().length >= 4
            ? String(updates.adminPw).trim()
            : existing.adminPw,
      };
      const nextReg = {
        ...reg,
        tenants: reg.tenants.map((t) =>
          String(t.id) === targetId ? { ...t, ...safePatch } : t
        ),
      };
      await saveRegistryToDb(nextReg);
      const tData = await getTenantFromDb(targetId);
      if (tData) {
        await saveTenantToDb(targetId, { ...tData, adminPw: safePatch.adminPw });
      }
      return sendJson(res, 200, { ok: true }, req);
    }

    if (req.method === 'POST' && urlPath === '/api/student/action') {
      const auth = verifyAuthToken(req);
      if (!auth || auth.role !== 'student' || !auth.tenantId || !auth.id) {
        return sendJson(res, 403, { ok: false, error: 'Student access required.' }, req);
      }
      const body = await readJsonBody(req);
      const type = String(body?.type || '').trim();
      const tData = await getTenantFromDb(auth.tenantId);
      if (!tData) {
        return sendJson(res, 404, { ok: false, error: 'Library data not found.' }, req);
      }
      const stuIdx = (tData.students || []).findIndex((s) => s.id === auth.id);
      if (stuIdx === -1) {
        return sendJson(res, 404, { ok: false, error: 'Student account not found.' }, req);
      }
      const stu = tData.students[stuIdx];
      let nextData = { ...tData };

      if (type === 'checkin') {
        const seat = String(body?.seat || '').trim().toUpperCase();
        const flag = String(body?.flag || '').slice(0, 120);
        const alreadyOpen = (nextData.att || []).some((x) => x.sid === auth.id && !x.out);
        if (alreadyOpen) {
          return sendJson(res, 400, { ok: false, error: 'Already checked in.' }, req);
        }
        if (!(nextData.seats || []).includes(seat)) {
          return sendJson(res, 400, { ok: false, error: 'Seat does not exist.' }, req);
        }
        if ((nextData.att || []).some((x) => !x.out && x.seat === seat)) {
          return sendJson(res, 400, { ok: false, error: `Seat ${seat} is occupied.` }, req);
        }
        const todayStr = new Date().toISOString().slice(0, 10);
        if (!stu.end || String(stu.end) < todayStr) {
          return sendJson(res, 400, { ok: false, error: 'Membership plan expired.' }, req);
        }
        const now = Number(body?.timestamp) || Date.now();
        nextData.att = [
          ...(nextData.att || []),
          { sid: auth.id, seat, in: now, out: null, flag },
        ];
      } else if (type === 'checkout') {
        const openIdx = (nextData.att || []).findIndex((x) => x.sid === auth.id && !x.out);
        if (openIdx === -1) {
          return sendJson(res, 400, { ok: false, error: 'Not checked in.' }, req);
        }
        const now = Number(body?.timestamp) || Date.now();
        nextData.att = nextData.att.map((x, i) =>
          i === openIdx ? { ...x, out: now } : x
        );
      } else if (type === 'add_complaint') {
        const cat = String(body?.cat || 'Other').trim().slice(0, 60);
        const msg = String(body?.msg || '').trim().slice(0, 1000);
        if (msg.length < 5) {
          return sendJson(res, 400, { ok: false, error: 'Please describe the issue.' }, req);
        }
        const cid = Number(nextData.cid) || 1;
        nextData.comps = [
          ...(nextData.comps || []),
          {
            id: cid,
            sid: auth.id,
            cat,
            msg,
            date: new Date().toISOString().slice(0, 10),
            status: 'Open',
            reply: '',
          },
        ];
        nextData.cid = cid + 1;
      } else if (type === 'reply_complaint') {
        const compId = Number(body?.compId);
        const text = String(body?.text || '').trim().slice(0, 1000);
        const time = String(body?.time || '').trim().slice(0, 20);
        if (!text) {
          return sendJson(res, 400, { ok: false, error: 'Type a message to send.' }, req);
        }
        nextData.comps = (nextData.comps || []).map((c) => {
          if (c.id !== compId || c.sid !== auth.id) return c;
          const prevReplies =
            c.replies || (c.reply ? [{ sender: 'admin', text: c.reply, time: c.date }] : []);
          return {
            ...c,
            replies: [...prevReplies, { sender: 'student', text, time }],
          };
        });
      } else if (type === 'change_password') {
        const curPw = String(body?.currentPassword || '');
        const newPw = String(body?.newPassword || '').trim();
        if (!verifyPassword(curPw, stu.pw)) {
          return sendJson(res, 400, { ok: false, error: 'Current password is incorrect.' }, req);
        }
        if (newPw.length < 4) {
          return sendJson(res, 400, { ok: false, error: 'Password must be at least 4 characters.' }, req);
        }
        const hashed = hashPassword(newPw);
        nextData.students = nextData.students.map((s, idx) =>
          idx === stuIdx ? { ...s, pw: hashed } : s
        );
      } else if (type === 'mark_notif_read') {
        const nid = String(body?.notifId || '');
        nextData.notifications = (nextData.notifications || []).map((n) =>
          n.id === nid && n.recipientRole === 'student' && n.sid === auth.id
            ? { ...n, read: true }
            : n
        );
      } else if (type === 'mark_all_notifs_read') {
        nextData.notifications = (nextData.notifications || []).map((n) =>
          n.recipientRole === 'student' && n.sid === auth.id ? { ...n, read: true } : n
        );
      } else if (type === 'clear_read_notifs') {
        nextData.notifications = (nextData.notifications || []).filter(
          (n) => !(n.recipientRole === 'student' && n.sid === auth.id && n.read)
        );
      } else {
        return sendJson(res, 400, { ok: false, error: 'Unsupported action.' }, req);
      }

      await saveTenantToDb(auth.tenantId, nextData);
      return sendJson(
        res,
        200,
        { ok: true, tenantData: sanitizeTenantForStudent(nextData, auth.id) },
        req
      );
    }

    if (urlPath.startsWith('/api/db/tenant/')) {
      const auth = verifyAuthToken(req);
      if (!auth) {
        return sendJson(res, 401, { ok: false, error: 'Authentication required.' }, req);
      }
      const tenantId = decodeURIComponent(urlPath.slice('/api/db/tenant/'.length)).trim();
      if (!tenantId) {
        return sendJson(res, 400, { ok: false, error: 'Missing tenant ID' }, req);
      }

      if (req.method === 'GET') {
        if (auth.role !== 'superadmin' && String(auth.tenantId) !== tenantId) {
          return sendJson(res, 403, { ok: false, error: 'Access denied.' }, req);
        }
        const data = await getTenantFromDb(tenantId);
        const safeData =
          auth.role === 'student'
            ? sanitizeTenantForStudent(data, auth.id)
            : stripTenantSecretsForAdmin(data);
        return sendJson(res, 200, { ok: true, data: safeData }, req);
      }

      if (req.method === 'PUT') {
        if (
          auth.role !== 'superadmin' &&
          !(auth.role === 'admin' && String(auth.tenantId) === tenantId)
        ) {
          return sendJson(res, 403, { ok: false, error: 'Admin access required.' }, req);
        }
        const body = await readJsonBody(req);
        if (!body?.state || typeof body.state !== 'object') {
          return sendJson(res, 400, { ok: false, error: 'Missing tenant state' }, req);
        }
        const saved = await saveTenantToDb(tenantId, body.state);
        if (!saved) {
          return sendJson(res, 503, { ok: false, error: 'Database unavailable.' }, req);
        }
        return sendJson(res, 200, { ok: true }, req);
      }

      if (req.method === 'DELETE') {
        if (auth.role !== 'superadmin') {
          return sendJson(res, 403, { ok: false, error: 'Super Admin access required.' }, req);
        }
        const deleted = await deleteTenantFromDb(tenantId);
        if (!deleted) {
          return sendJson(res, 503, { ok: false, error: 'Database unavailable.' }, req);
        }
        return sendJson(res, 200, { ok: true }, req);
      }
    }

    if (req.method === 'GET' && urlPath === '/api/smtp') {
      const auth = verifyAuthToken(req);
      if (!auth || auth.role !== 'superadmin') {
        return sendJson(res, 403, { ok: false, error: 'Super Admin access required.' }, req);
      }
      const cfg = await resolveSmtpConfig();
      return sendJson(res, 200, { ok: true, config: getPublicConfig(cfg) }, req);
    }

    if (req.method === 'POST' && urlPath === '/api/smtp') {
      const auth = verifyAuthToken(req);
      if (!auth || auth.role !== 'superadmin') {
        return sendJson(res, 403, { ok: false, error: 'Super Admin access required.' }, req);
      }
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
      return sendJson(res, 200, { ok: true, config: getPublicConfig(next) }, req);
    }

    if (req.method === 'POST' && urlPath === '/api/smtp/test') {
      const auth = verifyAuthToken(req);
      if (!auth || auth.role !== 'superadmin') {
        return sendJson(res, 403, { ok: false, error: 'Super Admin access required.' }, req);
      }
      const body = await readJsonBody(req);
      const cfg = await resolveSmtpConfig();
      const to = String(body.to || cfg.user || '').trim();
      if (!cfg.host || !cfg.user || !cfg.pass) {
        return sendJson(
          res,
          400,
          { ok: false, error: 'Please save SMTP host, email and app password first.' },
          req
        );
      }
      if (!to || !to.includes('@')) {
        return sendJson(res, 400, { ok: false, error: 'Enter a valid test recipient email.' }, req);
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
      return sendJson(res, 200, { ok: true, message: `Test email sent to ${to}` }, req);
    }

    if (req.method === 'POST' && urlPath === '/api/email/welcome') {
      const auth = verifyAuthToken(req);
      if (!auth || (auth.role !== 'admin' && auth.role !== 'superadmin')) {
        return sendJson(res, 403, { ok: false, error: 'Admin access required.' }, req);
      }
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
      const auth = verifyAuthToken(req);
      if (!auth || auth.role !== 'superadmin') {
        return sendJson(res, 403, { ok: false, error: 'Super Admin access required.' }, req);
      }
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
          error: 'Database unavailable right now.',
        }, req);
      }

      const ip = getClientIp(req);
      const rlForgotIp = await checkRateLimit(db, `forgot:ip:${ip}`, 10, 15 * 60 * 1000);
      const rlForgotEmail = await checkRateLimit(db, `forgot:email:${emailLower}`, 5, 15 * 60 * 1000);
      if (!rlForgotIp.allowed || !rlForgotEmail.allowed) {
        return sendJson(res, 429, {
          ok: false,
          error: 'Too many OTP requests. Please wait a few minutes and try again.',
        }, req);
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
          error: 'Database unavailable right now.',
        }, req);
      }

      const ip = getClientIp(req);
      const rlForgotIp = await checkRateLimit(db, `forgot:ip:${ip}`, 10, 15 * 60 * 1000);
      const rlForgotEmail = await checkRateLimit(db, `forgot:email:${emailLower}`, 5, 15 * 60 * 1000);
      if (!rlForgotIp.allowed || !rlForgotEmail.allowed) {
        return sendJson(res, 429, {
          ok: false,
          error: 'Too many OTP requests. Please wait a few minutes and try again.',
        }, req);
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
      if (!safeCompare(otp, String(doc.otp))) {
        await db.collection('password_resets').updateOne(
          { _id: emailLower },
          { $inc: { attempts: 1 } }
        );
        return sendJson(res, 400, { ok: false, error: 'Wrong OTP. Please check your email.' }, req);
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
          error: 'Database unavailable right now.',
        }, req);
      }

      const ip = getClientIp(req);
      const rlForgotIp = await checkRateLimit(db, `forgot:ip:${ip}`, 10, 15 * 60 * 1000);
      const rlForgotEmail = await checkRateLimit(db, `forgot:email:${emailLower}`, 5, 15 * 60 * 1000);
      if (!rlForgotIp.allowed || !rlForgotEmail.allowed) {
        return sendJson(res, 429, {
          ok: false,
          error: 'Too many OTP requests. Please wait a few minutes and try again.',
        }, req);
      }

      const doc = await db.collection('password_resets').findOne({ _id: emailLower });
      if (!doc || !doc.verified || !safeCompare(otp, String(doc.otp))) {
        return sendJson(res, 400, { ok: false, error: 'OTP verification required.' }, req);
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
