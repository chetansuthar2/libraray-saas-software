import {
  DAY_MS,
  DEFAULT_REMINDER_RULES,
  STORAGE_KEY as LEGACY_STORAGE_KEY,
  addDays,
  createSeedData,
  diffDays,
  generateSeats,
  normalizeAttendance,
  normalizeComplaints,
  syncNotificationsForState,
  today,
} from './library';

export const SAAS_REGISTRY_KEY = 'lib_saas_registry_v1';
export const SAAS_SESSION_KEY = 'lib_saas_session_v1';
export const PENDING_QR_KEY = 'lib_pending_qr_v1';
export const TENANT_KEY_PREFIX = 'lib_tenant_';

export const getTenantStorageKey = (tenantId) => `${TENANT_KEY_PREFIX}${tenantId}`;

export function slugify(str = '') {
  return (
    String(str)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 24) || 'library'
  );
}

export function makePrefix(str = 'LIB') {
  const clean = String(str)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 3);
  return clean || 'LIB';
}

export const DEFAULT_SAAS_PLANS = [
  {
    id: 'starter',
    name: 'Starter',
    price: 499,
    days: 30,
    maxSeats: 40,
    maxStudents: 100,
    tagline: 'Best for small study halls',
  },
  {
    id: 'growth',
    name: 'Growth',
    price: 999,
    days: 30,
    maxSeats: 100,
    maxStudents: 300,
    tagline: 'Most popular for growing libraries',
  },
  {
    id: 'pro',
    name: 'Pro Unlimited',
    price: 1799,
    days: 30,
    maxSeats: 250,
    maxStudents: 1000,
    tagline: 'Multi-shift halls & high capacity',
  },
  {
    id: 'custom',
    name: 'Custom Plan',
    price: 0,
    days: 30,
    maxSeats: 150,
    maxStudents: 500,
    isCustom: true,
    tagline: 'Set custom price, seats & student limit for any library',
  },
];

export function isTenantExpired(tenant) {
  if (!tenant?.expiresAt) return false;
  return diffDays(tenant.expiresAt) < 0;
}

export function getTenantEffectiveStatus(tenant) {
  if (!tenant) return 'suspended';
  if (tenant.status === 'suspended') return 'suspended';
  if (isTenantExpired(tenant)) return 'expired';
  return 'active';
}

export function getTenantStatusMeta(tenant) {
  const eff = getTenantEffectiveStatus(tenant);
  if (eff === 'active') return ['Active', 'gn'];
  if (eff === 'expired') return ['Expired', 'rd'];
  return ['Blocked', 'rd'];
}

export function getSaasPlan(plans, planId) {
  return (plans || DEFAULT_SAAS_PLANS).find((p) => p.id === planId) || plans?.[0] || DEFAULT_SAAS_PLANS[0];
}

export function normalizeTenantState(parsed, tenant) {
  if (!parsed || typeof parsed !== 'object') return null;
  if (!parsed.qrSecret) parsed.qrSecret = makePrefix(tenant?.studentPrefix || tenant?.name || 'LIB') + '26';
  if (!parsed.seatsPerRow) parsed.seatsPerRow = 6;
  if (!Array.isArray(parsed.seats) || parsed.seats.length === 0) {
    parsed.seats = generateSeats(Math.min(24, tenant?.maxSeats || 24), parsed.seatsPerRow);
  }
  if (!Array.isArray(parsed.plans)) parsed.plans = [];
  if (!Array.isArray(parsed.students)) parsed.students = [];
  if (!Array.isArray(parsed.pays)) parsed.pays = [];
  if (!Array.isArray(parsed.walkins)) parsed.walkins = [];
  if (!Array.isArray(parsed.enquiries)) parsed.enquiries = [];
  if (!Array.isArray(parsed.comps)) parsed.comps = [];
  if (!parsed.eid) parsed.eid = (parsed.enquiries?.length || 0) + 1;
  if (!parsed.sid) parsed.sid = parsed.students.reduce((m, s) => Math.max(m, Number(s.id) || 0), 0) + 1;
  if (!parsed.pid) parsed.pid = parsed.plans.reduce((m, p) => Math.max(m, Number(p.id) || 0), 0) + 1;
  if (!parsed.nid) parsed.nid = parsed.pays.reduce((m, p) => Math.max(m, Number(p.id) || 0), 0) + 1;
  if (!parsed.cid) parsed.cid = parsed.comps.reduce((m, c) => Math.max(m, Number(c.id) || 0), 0) + 1;
  if (!Array.isArray(parsed.reminderRules)) {
    parsed.reminderRules = DEFAULT_REMINDER_RULES.map((r) => ({ ...r }));
    parsed.rid = DEFAULT_REMINDER_RULES.length + 1;
  }
  if (!parsed.rid) {
    parsed.rid = parsed.reminderRules.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0) + 1;
  }
  if (!Array.isArray(parsed.notifications)) parsed.notifications = [];
  parsed.comps = normalizeComplaints(parsed.comps);
  parsed.att = normalizeAttendance(parsed.att);
  if (tenant?.adminPw && parsed.adminPw !== tenant.adminPw) {
    parsed.adminPw = tenant.adminPw;
  }
  const synced = syncNotificationsForState(parsed);
  if (synced.changed) parsed.notifications = synced.notifications;
  return parsed;
}

export function createBlankTenantData(tenant, seatCount = 24) {
  const safeSeats = Math.max(1, Math.min(250, Number(seatCount) || 24));
  const perRow = safeSeats <= 12 ? 4 : safeSeats <= 36 ? 6 : 8;
  const prefix = makePrefix(tenant?.studentPrefix || tenant?.name || 'LIB');
  const starterPlans = [
    { id: 1, name: 'Monthly Day', type: 'seat', price: 800, days: 30, shift: 'day' },
    { id: 2, name: 'Monthly Night', type: 'seat', price: 700, days: 30, shift: 'night' },
    { id: 3, name: 'Monthly Full day', type: 'seat', price: 1200, days: 30, shift: 'full' },
    { id: 4, name: '1-Day Pass', type: 'seat', price: 60, days: 1, shift: 'full' },
    { id: 5, name: 'Key Locker', type: 'facility', price: 150, days: 30, shift: '', trackUnits: true, maxUnits: 20 },
  ];

  return {
    adminPw: tenant?.adminPw || 'admin123',
    sess: null,
    plans: starterPlans,
    seatsPerRow: perRow,
    qrSecret: `${prefix}${String(Math.floor(10 + Math.random() * 89))}`,
    seats: generateSeats(safeSeats, perRow),
    students: [],
    pays: [],
    att: [],
    walkins: [],
    enquiries: [],
    comps: [],
    reminderRules: DEFAULT_REMINDER_RULES.map((r) => ({ ...r })),
    notifications: [],
    rid: DEFAULT_REMINDER_RULES.length + 1,
    eid: 1,
    nid: 1,
    sid: 1,
    pid: starterPlans.length + 1,
    cid: 1,
  };
}

export function loadTenantState(tenant) {
  if (!tenant?.id) return createSeedData();
  const key = getTenantStorageKey(tenant.id);
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      const norm = normalizeTenantState(parsed, tenant);
      if (norm) return norm;
    }
  } catch {
    // ignore storage errors
  }

  // If this is the default primary library, migrate any legacy single-library data seamlessly
  if (tenant.isPrimary) {
    try {
      const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacyRaw) {
        const legacyParsed = JSON.parse(legacyRaw);
        const norm = normalizeTenantState(legacyParsed, tenant);
        if (norm) {
          norm.sess = null;
          saveTenantState(tenant.id, norm);
          return norm;
        }
      }
    } catch {
      // ignore legacy migration error
    }
    const seeded = createSeedData();
    seeded.sess = null;
    seeded.adminPw = tenant.adminPw || seeded.adminPw;
    saveTenantState(tenant.id, seeded);
    return seeded;
  }

  const blank = createBlankTenantData(tenant, Math.min(24, tenant.maxSeats || 24));
  saveTenantState(tenant.id, blank);
  return blank;
}

export function saveTenantState(tenantId, tenantState) {
  if (!tenantId || !tenantState) return;
  try {
    const safeCopy = { ...tenantState, sess: null };
    localStorage.setItem(getTenantStorageKey(tenantId), JSON.stringify(safeCopy));
  } catch {
    // ignore storage errors
  }
}

export function deleteTenantStorage(tenantId) {
  if (!tenantId) return;
  try {
    localStorage.removeItem(getTenantStorageKey(tenantId));
  } catch {
    // ignore
  }
}

export function getTenantUsage(tenant) {
  try {
    const raw = localStorage.getItem(getTenantStorageKey(tenant.id));
    if (!raw) {
      return { students: 0, activeStudents: 0, seats: 0, insideNow: 0, revenueThisMonth: 0 };
    }
    const data = JSON.parse(raw);
    const students = Array.isArray(data.students) ? data.students : [];
    const activeStudents = students.filter((s) => s.end && diffDays(s.end) >= 0).length;
    const seats = Array.isArray(data.seats) ? data.seats.length : 0;
    const insideNow = (Array.isArray(data.att) ? data.att : []).filter((a) => !a.out).length;
    const curMonth = today().slice(0, 7);
    const revenueThisMonth = (Array.isArray(data.pays) ? data.pays : [])
      .filter((p) => String(p.date || '').startsWith(curMonth))
      .reduce((sum, p) => sum + (Number(p.amt) || 0), 0);
    return { students: students.length, activeStudents, seats, insideNow, revenueThisMonth };
  } catch {
    return { students: 0, activeStudents: 0, seats: 0, insideNow: 0, revenueThisMonth: 0 };
  }
}

export function createDefaultSaasRegistry() {
  const t = today();
  let primaryAdminPw = 'admin123';
  try {
    const legacy = JSON.parse(localStorage.getItem(LEGACY_STORAGE_KEY) || 'null');
    if (legacy?.adminPw) primaryAdminPw = legacy.adminPw;
  } catch {
    // ignore
  }

  const primaryTenant = {
    id: 'lib_central',
    name: 'Central Study Library',
    slug: 'central',
    ownerName: 'Rajesh Verma',
    phone: '9825011223',
    email: 'owner@centrallibrary.in',
    city: 'Vadodara',
    adminUsername: 'admin',
    adminPw: primaryAdminPw,
    studentPrefix: 'LIB',
    planId: 'growth',
    monthlyFee: 999,
    maxSeats: 100,
    maxStudents: 300,
    status: 'active',
    createdAt: addDays(t, -45),
    expiresAt: addDays(t, 28),
    isPrimary: true,
    notes: 'Default library migrated with sample student data.',
  };

  const secondTenant = {
    id: 'lib_apex',
    name: 'Apex Reading Room',
    slug: 'apex',
    ownerName: 'Meera Joshi',
    phone: '9898044556',
    email: 'meera@apexreading.in',
    city: 'Ahmedabad',
    adminUsername: 'apexadmin',
    adminPw: 'apex123',
    studentPrefix: 'APX',
    planId: 'starter',
    monthlyFee: 499,
    maxSeats: 40,
    maxStudents: 100,
    status: 'active',
    createdAt: addDays(t, -10),
    expiresAt: addDays(t, 20),
    isPrimary: false,
    notes: 'Client library account.',
  };

  // Ensure primary tenant storage is initialized from legacy or seed immediately
  loadTenantState(primaryTenant);
  const apexData = createBlankTenantData(secondTenant, 20);
  saveTenantState(secondTenant.id, apexData);

  return {
    platformName: 'Library ERP',
    supportPhone: '9800098000',
    superAdmin: {
      username: 'superadmin',
      pw: 'super123',
      name: 'Main Admin',
    },
    saasPlans: DEFAULT_SAAS_PLANS.map((p) => ({ ...p })),
    tenants: [primaryTenant, secondTenant],
    saasPayments: [
      {
        id: 1,
        tenantId: primaryTenant.id,
        tenantName: primaryTenant.name,
        planName: 'Growth',
        amt: 999,
        days: 30,
        date: addDays(t, -2),
        mode: 'UPI',
        note: 'Monthly renewal',
      },
    ],
    spid: 2,
  };
}

export function loadSaasRegistry() {
  try {
    const raw = localStorage.getItem(SAAS_REGISTRY_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.tenants) && parsed.superAdmin) {
        if (!Array.isArray(parsed.saasPlans) || parsed.saasPlans.length === 0) {
          parsed.saasPlans = DEFAULT_SAAS_PLANS.map((p) => ({ ...p }));
        } else if (!parsed.saasPlans.some((p) => p.id === 'custom' || p.isCustom)) {
          const customDef = DEFAULT_SAAS_PLANS.find((p) => p.id === 'custom');
          if (customDef) parsed.saasPlans.push({ ...customDef });
        }
        if (!Array.isArray(parsed.saasPayments)) parsed.saasPayments = [];
        if (!parsed.spid) {
          parsed.spid = parsed.saasPayments.reduce((m, p) => Math.max(m, Number(p.id) || 0), 0) + 1;
        }
        if (!parsed.platformName) parsed.platformName = 'Library ERP';
        if (!parsed.supportPhone) parsed.supportPhone = '9800098000';
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  const fresh = createDefaultSaasRegistry();
  saveSaasRegistry(fresh);
  return fresh;
}

export function saveSaasRegistry(registry) {
  try {
    localStorage.setItem(SAAS_REGISTRY_KEY, JSON.stringify(registry));
  } catch {
    // ignore storage errors
  }
}

function readSessionCookie() {
  try {
    if (typeof document === 'undefined') return null;
    const prefix = `${SAAS_SESSION_KEY}=`;
    const parts = document.cookie.split(';');
    for (const part of parts) {
      const trimmed = part.trim();
      if (trimmed.startsWith(prefix)) {
        const parsed = JSON.parse(decodeURIComponent(trimmed.slice(prefix.length)));
        if (parsed && parsed.role) return parsed;
      }
    }
  } catch {
    // ignore cookie errors
  }
  return null;
}

function writeSessionCookie(session) {
  try {
    if (typeof document === 'undefined') return;
    if (!session) {
      document.cookie = `${SAAS_SESSION_KEY}=; max-age=0; path=/; SameSite=Lax`;
    } else {
      const encoded = encodeURIComponent(JSON.stringify(session));
      document.cookie = `${SAAS_SESSION_KEY}=${encoded}; max-age=31536000; path=/; SameSite=Lax`;
    }
  } catch {
    // ignore cookie errors
  }
}

export function loadSaasSession() {
  try {
    const raw = localStorage.getItem(SAAS_SESSION_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.role) return parsed;
    }
  } catch {
    // ignore
  }
  const fromCookie = readSessionCookie();
  if (fromCookie) {
    try {
      localStorage.setItem(SAAS_SESSION_KEY, JSON.stringify(fromCookie));
    } catch {
      // ignore
    }
    return fromCookie;
  }
  return null;
}

export function saveSaasSession(session) {
  try {
    if (!session) localStorage.removeItem(SAAS_SESSION_KEY);
    else localStorage.setItem(SAAS_SESSION_KEY, JSON.stringify(session));
  } catch {
    // ignore
  }
  writeSessionCookie(session);
}

export function loadPendingQr() {
  try {
    const val = sessionStorage.getItem(PENDING_QR_KEY);
    return val ? String(val).trim() : null;
  } catch {
    return null;
  }
}

export function savePendingQr(qrValue) {
  try {
    if (!qrValue) sessionStorage.removeItem(PENDING_QR_KEY);
    else sessionStorage.setItem(PENDING_QR_KEY, String(qrValue).trim());
  } catch {
    // ignore
  }
}

export function findStudentAcrossTenants(tenants, identifier, password) {
  const u = String(identifier || '').trim().toLowerCase();
  const w = String(password || '');
  if (!u || !w) return null;

  for (const tenant of tenants || []) {
    try {
      const raw = localStorage.getItem(getTenantStorageKey(tenant.id));
      if (!raw) continue;
      const data = JSON.parse(raw);
      const students = Array.isArray(data?.students) ? data.students : [];
      const student = students.find(
        (s) =>
          (String(s.uid || '').toLowerCase() === u || String(s.phone || '') === u) &&
          s.pw === w
      );
      if (student) {
        return { tenant, student };
      }
    } catch {
      // ignore corrupted tenant storage
    }
  }
  return null;
}

export function buildTenantCredentialsText(tenant, platformName = 'Library ERP') {
  const url = typeof window !== 'undefined' ? window.location.origin : '';
  return [
    `${platformName} — Library Login Details`,
    `Library: ${tenant.name}`,
    `Plan: ${String(tenant.planId || 'starter').toUpperCase()} (valid till ${tenant.expiresAt})`,
    url ? `Portal URL: ${url}` : '',
    `Admin Username: ${tenant.adminUsername}`,
    `Password: ${tenant.adminPw}`,
    `Student ID Prefix: ${tenant.studentPrefix}`,
  ]
    .filter(Boolean)
    .join('\n');
}

export function exportSaasBackup(registry) {
  const tenantData = {};
  (registry.tenants || []).forEach((t) => {
    try {
      tenantData[t.id] = JSON.parse(localStorage.getItem(getTenantStorageKey(t.id)) || 'null');
    } catch {
      tenantData[t.id] = null;
    }
  });
  const payload = {
    exportedAt: new Date(Date.now()).toISOString(),
    registry,
    tenantData,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `library-erp-saas-backup-${today()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}

export const formatDaysLeft = (expiresAt) => {
  if (!expiresAt) return 'No expiry';
  const d = diffDays(expiresAt);
  if (d < 0) return `Expired ${Math.abs(d)}d ago`;
  if (d === 0) return 'Expires today';
  return `${d}d left`;
};

export const SAAS_DAY_MS = DAY_MS;
