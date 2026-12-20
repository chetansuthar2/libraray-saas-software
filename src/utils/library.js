export const DAY_MS = 864e5;
export const RESOLVED_RETENTION_MS = 2 * DAY_MS;
export const STORAGE_KEY = 'lib3';

const formatSeedAadhaar = (idx, last4) =>
  `Aadhaar ${4215 + idx * 31} ${8903 + idx * 17} ${last4}`;

export function normalizeComplaints(comps = [], now = Date.now()) {
  return (Array.isArray(comps) ? comps : [])
    .map((c) =>
      c.status === 'Resolved' && !c.resolvedAt
        ? { ...c, resolvedAt: now }
        : c
    )
    .filter(
      (c) =>
        c.status !== 'Resolved' ||
        now - (c.resolvedAt || now) < RESOLVED_RETENTION_MS
    );
}

export function getResolvedCountdown(comp, now = Date.now()) {
  if (!comp || comp.status !== 'Resolved') return '';
  const resolvedAt = comp.resolvedAt || now;
  const msLeft = Math.max(0, RESOLVED_RETENTION_MS - (now - resolvedAt));
  if (msLeft === 0) return 'Removing soon';
  const totalHours = Math.ceil(msLeft / 36e5);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days > 0 && hours > 0) return `Deletes in ${days}d ${hours}h`;
  if (days > 0) return `Deletes in ${days}d`;
  return `Deletes in ${totalHours}h`;
}

export const fmt = (d) => new Date(d).toISOString().slice(0, 10);
export const today = () => fmt(Date.now());
export const getCurrentMonthKey = (now = Date.now()) => fmt(now).slice(0, 7);

export function normalizeAttendance(att = [], now = Date.now()) {
  const curMonth = getCurrentMonthKey(now);
  return (Array.isArray(att) ? att : []).filter((x) => {
    if (!x || !x.in) return false;
    return fmt(x.in).slice(0, 7) >= curMonth;
  });
}
export const addDays = (d, n) => fmt(new Date(d).getTime() + n * DAY_MS);
export const diffDays = (d) => Math.round((new Date(d) - new Date(today())) / DAY_MS);

export const SH = {
  day: { n: 'Day', s: 6, e: 16 },
  night: { n: 'Night', s: 16, e: 23 },
  full: { n: 'Full day', s: 6, e: 23 },
};

export const TIME_SLOTS = [
  { id: 'Full Day (06:00 – 23:00)', shift: 'full' },
  { id: 'Half Day · Morning (06:00 – 16:00)', shift: 'day' },
  { id: 'Half Day · Night (16:00 – 23:00)', shift: 'night' },
];

export const defaultTimeSlotForShift = (shift) =>
  TIME_SLOTS.find((t) => t.shift === shift)?.id || TIME_SLOTS[0].id;

export const getShiftFromTimeSlot = (timeSlot, fallbackShift = 'day') => {
  const s = String(timeSlot || '').toLowerCase();
  if (s.includes('full')) return 'full';
  if (s.includes('night')) return 'night';
  if (s.includes('morning') || s.includes('day')) return 'day';
  return fallbackShift === 'all' ? 'full' : fallbackShift;
};

export const formatHour12 = (hour24) => {
  const h = Number(hour24);
  if (!Number.isFinite(h)) return '';
  const norm = ((h % 24) + 24) % 24;
  const suffix = norm >= 12 ? 'PM' : 'AM';
  const h12 = norm % 12 || 12;
  return `${h12}:00 ${suffix}`;
};

export const getExpectedExitTime = (student, plans = []) => {
  if (!student) return '';
  const plan = getPlan(plans, student.plan);
  const shiftKey = getShiftFromTimeSlot(student.timeSlot, plan?.shift || 'full');
  const endHour = SH[shiftKey]?.e ?? 23;
  return formatHour12(endHour);
};

export const PLAN_DURATIONS = [
  { key: 'monthly', label: 'Monthly', days: 30 },
  { key: 'quarterly', label: '3 Months', days: 90 },
  { key: 'half_yearly', label: '6 Months', days: 180 },
  { key: 'yearly', label: 'Yearly', days: 365 },
  { key: 'daily', label: '1 Day', days: 1 },
  { key: 'custom', label: 'Custom', days: null },
];

export const formatDuration = (days) => {
  const d = Number(days);
  if (!d || d === 0) return 'One-time';
  if (d === 1) return '1 Day';
  if (d === 30) return 'Monthly (30d)';
  if (d === 90) return '3 Months (90d)';
  if (d === 180) return '6 Months (180d)';
  if (d === 365) return 'Yearly (365d)';
  return `${d} days`;
};

export const isAddonActive = (addon) =>
  Boolean(addon && (addon.oneTime || !addon.end || diffDays(addon.end) >= 0));

export const AT = {
  dash: ['Dashboard', 'Today at the library', 'dash'],
  rev: ['Revenue', 'Income and receipts', 'rev'],
  stu: ['Students', 'Register, renew and track plans', 'stu'],
  att: ['Attendance', 'Live presence and attendance log', 'att'],
  seat: ['Seats', 'Configure rows, columns and seat QR codes', 'seat'],
  plan: ['Plans', 'Seat plans and facilities', 'plan'],
  walk: ['1-Day Pass', 'Live seat check and 1-day visitor charges', 'walk'],
  enq: ['Follow Up', 'Follow up with expiring, unrenewed & new leads', 'phone'],
  comp: ['Complaints', 'Issues raised by students', 'msg'],
  notif: ['Notifications', 'Expiry alerts & automated reminders', 'bell'],
  backup: ['Backup', 'Download full library Excel backup (.xlsx)', 'download'],
  sett: ['Settings', 'Expiry reminder rules & configuration', 'settings'],
  profile: ['Profile', 'Library details, login & plan', 'shield'],
};

export const ST = {
  home: ['My account', 'Your plan, profile and status', 'dash'],
  scan: ['Scan', 'Scan seat QR to mark entry or exit', 'scan'],
  sseat: ['Seat chart', 'See live sitting & free seats in the hall', 'seat'],
  hist: ['Attendance', 'Your monthly entry and exit', 'clock'],
  pay: ['Payments', 'Your transaction history', 'card'],
  extra: ['Add Plan', 'Locker and add-on plans', 'plan'],
  help: ['Help', 'Raise a complaint', 'msg'],
};

export const SAT = {
  sa_dash: ['Overview', 'All libraries, revenue & platform health', 'dash'],
  sa_libs: ['Libraries', 'Add, manage, renew or block client libraries', 'building'],
  sa_renew: ['Renewals', 'Expired & expiring library subscriptions', 'bell'],
  sa_plans: ['SaaS Plans', 'Pricing tiers & seat limits sold to libraries', 'plan'],
  sa_rev: ['Billing', 'Subscription payment history', 'rev'],
  sa_sett: ['Profile', 'Super Admin profile, credentials & backups', 'settings'],
};

export const rp = () => Math.random().toString(36).slice(2, 8);
export const uid = (i, prefix = 'LIB') => String(prefix || 'LIB').toUpperCase() + (1000 + i);

export function generateSeats(totalSeats = 24, seatsPerRow = 6) {
  const count = Math.max(1, Math.min(250, Number(totalSeats) || 24));
  const perRow = Math.max(1, Math.min(15, Number(seatsPerRow) || 6));
  const seats = [];
  for (let i = 0; i < count; i++) {
    const rowIdx = Math.floor(i / perRow);
    const colNum = (i % perRow) + 1;
    const rowLabel =
      rowIdx < 26 ? String.fromCharCode(65 + rowIdx) : 'R' + (rowIdx + 1);
    seats.push(`${rowLabel}${colNum}`);
  }
  return seats;
}

export const getSeatRow = (seat) => {
  const match = String(seat).match(/^([A-Za-z]+)/);
  return match ? match[1] : 'A';
};

export const makeSeatQrValue = (seat, qrSecret) =>
  `LIBRAONE:SEAT:${seat}:${qrSecret}`;

export function makeSeatQrUrl(seat, qrSecret, tenantId = '', origin = '') {
  const cleanSeat = String(seat || '').trim().toUpperCase();
  const cleanSecret = String(qrSecret || '').trim();
  const base =
    origin ||
    (typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : '');
  if (!base) return makeSeatQrValue(cleanSeat, cleanSecret);
  const params = new URLSearchParams();
  params.set('s', cleanSeat);
  params.set('k', cleanSecret);
  if (tenantId) params.set('t', String(tenantId).trim());
  return `${base}/?${params.toString()}`;
}

export const makeDeskQrValue = (code) => `LIBRAONE:DESK:${code}`;

export function extractQrFromUrl(search = '') {
  const rawSearch = String(search || '').trim();
  if (!rawSearch) return null;
  const query = rawSearch.startsWith('?') ? rawSearch.slice(1) : rawSearch;
  if (!query) return null;
  const params = new URLSearchParams(query);
  const qr = params.get('qr');
  if (qr) return qr.trim();

  const seat = (params.get('s') || params.get('seat') || '').trim().toUpperCase();
  const secret = (params.get('k') || params.get('secret') || '').trim();
  const tenantId = (params.get('t') || params.get('tenant') || '').trim();
  if (seat && secret) {
    return tenantId ? `${makeSeatQrValue(seat, secret)}::T:${tenantId}` : makeSeatQrValue(seat, secret);
  }
  return null;
}

export function parseQrPayload(rawText) {
  const raw = String(rawText || '').trim();
  if (!raw) return null;

  // Handle full URLs (from phone camera scans) or query strings
  if (/^https?:\/\//i.test(raw) || raw.startsWith('?')) {
    try {
      const search = raw.startsWith('?') ? raw : new URL(raw).search;
      const params = new URLSearchParams(search);
      const tenantId = (params.get('t') || params.get('tenant') || '').trim();
      const qrParam = params.get('qr');
      if (qrParam) {
        const inner = parseQrPayload(qrParam);
        if (inner) return { ...inner, tenantId: inner.tenantId || tenantId };
      }
      const seat = (params.get('s') || params.get('seat') || '').trim().toUpperCase();
      const secret = (params.get('k') || params.get('secret') || '').trim();
      if (seat && secret) {
        return {
          type: 'seat',
          seat,
          secret,
          tenantId,
        };
      }
    } catch {
      return null;
    }
  }

  // Handle canonical string with optional ::T:tenantId suffix
  if (raw.startsWith('LIBRAONE:SEAT:')) {
    const [mainPart, tenantPart] = raw.split('::T:');
    const parts = mainPart.split(':');
    if (parts.length >= 4) {
      return {
        type: 'seat',
        seat: parts[2].trim().toUpperCase(),
        secret: parts.slice(3).join(':').trim(),
        tenantId: (tenantPart || '').trim(),
      };
    }
  }

  if (raw.startsWith('LIBRAONE:DESK:')) {
    const code = raw.slice('LIBRAONE:DESK:'.length).trim();
    if (/^\d{6}$/.test(code)) {
      return { type: 'desk', code, tenantId: '' };
    }
  }

  if (/^\d{6}$/.test(raw)) {
    return { type: 'desk', code: raw, tenantId: '' };
  }

  return null;
}

export const DEFAULT_REMINDER_RULES = [
  {
    id: 1,
    title: '3 Days Before Expiry Reminder',
    target: 'student',
    timing: 'before',
    days: 3,
    enabled: true,
    message:
      'Hi {name}, your {plan} plan will expire in 3 days ({end}). Please renew on time to keep your library access active.',
  },
  {
    id: 2,
    title: 'On Expiry Day Reminder',
    target: 'student',
    timing: 'on',
    days: 0,
    enabled: true,
    message:
      'Hi {name}, your {plan} plan expires today ({end}). Please renew your plan to continue studying.',
  },
  {
    id: 3,
    title: '1 Day After Expiry Reminder',
    target: 'student',
    timing: 'after',
    days: 1,
    enabled: true,
    message:
      'Hi {name}, your {plan} plan expired yesterday ({end}). Renew now to restore your library entry.',
  },
  {
    id: 4,
    title: '2 Days After Expiry Reminder',
    target: 'student',
    timing: 'after',
    days: 2,
    enabled: true,
    message:
      'Hi {name}, your {plan} plan expired 2 days ago ({end}). Please renew your membership at the desk.',
  },
  {
    id: 5,
    title: '1 Day Before Expiry Alert',
    target: 'admin',
    timing: 'before',
    days: 1,
    enabled: true,
    message: '{name} ({uid}) — {plan} plan expires tomorrow ({end}).',
  },
  {
    id: 6,
    title: 'Expiring Today Alert',
    target: 'admin',
    timing: 'on',
    days: 0,
    enabled: true,
    message: '{name} ({uid}) — {plan} plan expires today ({end}).',
  },
  {
    id: 7,
    title: '1 Day After Expiry Alert',
    target: 'admin',
    timing: 'after',
    days: 1,
    enabled: true,
    message: '{name} ({uid}) — {plan} plan expired yesterday ({end}). Follow up for renewal.',
  },
];

export function formatRuleTimingLabel(rule) {
  if (!rule) return '';
  if (rule.timing === 'on' || Number(rule.days) === 0) return 'On expiry day';
  const d = Math.abs(Number(rule.days) || 0);
  const unit = d === 1 ? 'day' : 'days';
  return rule.timing === 'before' ? `${d} ${unit} before expiry` : `${d} ${unit} after expiry`;
}

export function getRuleSignedOffset(rule) {
  if (!rule || rule.timing === 'on') return 0;
  const d = Math.abs(Number(rule.days) || 0);
  return rule.timing === 'before' ? -d : d;
}

function renderRuleTemplate(template, student, planName) {
  return String(template || '')
    .replace(/\{name\}/g, student.name || 'Student')
    .replace(/\{uid\}/g, student.uid || '-')
    .replace(/\{plan\}/g, planName || 'Membership')
    .replace(/\{end\}/g, student.end || '-');
}

export function syncNotificationsForState(stateObj, now = Date.now()) {
  const rules = Array.isArray(stateObj?.reminderRules)
    ? stateObj.reminderRules
    : DEFAULT_REMINDER_RULES;
  const students = Array.isArray(stateObj?.students) ? stateObj.students : [];
  const plans = Array.isArray(stateObj?.plans) ? stateObj.plans : [];
  const existing = Array.isArray(stateObj?.notifications)
    ? stateObj.notifications
    : [];

  const todayStr = today();
  const seenKeys = new Set(existing.map((n) => n.dedupKey));
  const added = [];

  rules.forEach((rule) => {
    if (!rule.enabled) return;
    const targetOffset = getRuleSignedOffset(rule);

    students.forEach((stu) => {
      if (!stu.end) return;
      const daysSinceExpiry = -diffDays(stu.end);
      if (daysSinceExpiry !== targetOffset) return;

      const dedupKey = `${rule.id}::${stu.id}::${todayStr}`;
      if (seenKeys.has(dedupKey)) return;
      seenKeys.add(dedupKey);

      const planName = getPlan(plans, stu.plan)?.name || 'Membership';
      added.push({
        id: `${rule.id}-${stu.id}-${todayStr}-${now}-${added.length}`,
        dedupKey,
        ruleId: rule.id,
        recipientRole: rule.target === 'admin' ? 'admin' : 'student',
        sid: stu.id,
        studentName: stu.name,
        studentPhone: stu.phone || '',
        title: rule.title,
        message: renderRuleTemplate(rule.message, stu, planName),
        timingLabel: formatRuleTimingLabel(rule),
        date: todayStr,
        createdAt: now,
        read: false,
      });
    });
  });

  if (added.length === 0) {
    return { notifications: existing, changed: false };
  }
  return {
    notifications: [...added, ...existing].slice(0, 120),
    changed: true,
  };
}

function hs(sid, d, hi, mi, ho, mo) {
  const t = (x) =>
    new Date(
      addDays(today(), -d) +
        'T' +
        String(x[0]).padStart(2, '0') +
        ':' +
        String(x[1]).padStart(2, '0')
    ).getTime();
  return {
    sid,
    seat: sid === 1 ? 'A1' : 'A2',
    in: t([hi, mi]),
    out: t([ho, mo]),
    flag: '',
  };
}

export function createSeedData() {
  const t = today();
  const pl = [
    { id: 1, name: 'Monthly Day', type: 'seat', price: 800, days: 30, shift: 'day' },
    { id: 2, name: 'Monthly Night', type: 'seat', price: 700, days: 30, shift: 'night' },
    { id: 3, name: 'Monthly Full day', type: 'seat', price: 1200, days: 30, shift: 'full' },
    { id: 4, name: '1-Day Pass', type: 'seat', price: 60, days: 1, shift: 'full' },
    { id: 5, name: 'Key Locker', type: 'facility', price: 150, days: 30, shift: '', trackUnits: true, maxUnits: 20 },
    { id: 6, name: 'AC Cabin Add-on', type: 'facility', price: 400, days: 30, shift: '', trackUnits: false, maxUnits: 0 },
  ];

  const nm = [
    ['Rahul Patel', 1, 'A1', 12],
    ['Priya Shah', 3, 'A2', 2],
    ['Amit Joshi', 2, 'A3', 0],
    ['Neha Mehta', 1, 'A4', -2],
    ['Karan Desai', 3, 'B1', 20],
    ['Sneha Rana', 2, 'B2', 5],
  ];

  const st = nm.map((n, i) => {
    const planObj = pl.find((p) => p.id === n[1]);
    return {
      id: i + 1,
      uid: uid(i + 1),
      pw: 'pass123',
      name: n[0],
      phone: '980000000' + (i + 1),
      email: n[0].split(' ')[0].toLowerCase() + '@example.com',
      addr: 'Alkapuri, Vadodara',
      plan: n[1],
      timeSlot: defaultTimeSlotForShift(planObj?.shift || 'day'),
      idProof: formatSeedAadhaar(i, String(4821 + i * 111).slice(-4)),
      seat: n[2],
      start: addDays(t, n[3] - 29),
      end: addDays(t, n[3]),
      addons: [],
    };
  });
  st[1].addons.push({ plan: 5, end: addDays(t, 14), unit: 7 });

  const pays = [];
  let id = 1;
  for (let m = 0; m < 6; m++) {
    for (let k = 0; k < 5 + m; k++) {
      const p = pl[[0, 2, 1][k % 3]];
      const s = st[k % 6];
      pays.push({
        id: id++,
        sid: s.id,
        name: s.name,
        phone: s.phone,
        email: s.email,
        plan: p.name,
        amt: p.price,
        date: addDays(t, -30 * m - k * 2),
        mode: k % 2 ? 'UPI' : 'Cash',
      });
    }
  }

  const att = [];
  for (let d = 40; d >= 1; d--) {
    if (d % 7) {
      for (const sid of [1, 2]) {
        if ((sid * d) % 5) {
          att.push(hs(sid, d, 8 + (d % 3), (d * 7) % 50, 15 + (d % 2), (d * 11) % 50));
        }
      }
    }
  }
  att.push({ sid: 1, seat: 'A1', in: Date.now() - 36e5, out: null, flag: '' });

  const baseState = {
    adminPw: 'admin123',
    sess: null,
    plans: pl,
    seatsPerRow: 6,
    qrSecret: 'LIB26',
    seats: generateSeats(24, 6),
    students: st,
    pays,
    att: normalizeAttendance(att),
    walkins: [],
    enquiries: [],
    comps: [
      {
        id: 1,
        sid: 2,
        cat: 'Locker',
        msg: 'My locker key is a bit stiff. Please check it.',
        date: t,
        status: 'Open',
        reply: '',
      },
    ],
    reminderRules: DEFAULT_REMINDER_RULES.map((r) => ({ ...r })),
    notifications: [],
    rid: DEFAULT_REMINDER_RULES.length + 1,
    eid: 1,
    nid: id + 1,
    sid: 7,
    pid: 7,
    cid: 2,
  };
  const synced = syncNotificationsForState(baseState);
  baseState.notifications = synced.notifications;
  return baseState;
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed) {
        if (!parsed.qrSecret) parsed.qrSecret = 'LIB26';
        if (!parsed.seatsPerRow) parsed.seatsPerRow = 6;
        if (!Array.isArray(parsed.walkins)) parsed.walkins = [];
        if (!Array.isArray(parsed.enquiries)) parsed.enquiries = [];
        if (!parsed.eid) parsed.eid = (parsed.enquiries?.length || 0) + 1;
        let migratedRules = false;
        if (!Array.isArray(parsed.reminderRules)) {
          parsed.reminderRules = DEFAULT_REMINDER_RULES.map((r) => ({ ...r }));
          parsed.rid = DEFAULT_REMINDER_RULES.length + 1;
          migratedRules = true;
        }
        if (!Array.isArray(parsed.notifications)) {
          parsed.notifications = [];
          migratedRules = true;
        }
        if (!parsed.rid) {
          parsed.rid =
            parsed.reminderRules.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0) + 1;
        }
        const syncedNotifs = syncNotificationsForState(parsed);
        if (syncedNotifs.changed) {
          parsed.notifications = syncedNotifs.notifications;
          migratedRules = true;
        }
        const hadMaskedSeedAadhaar =
          Array.isArray(parsed.students) &&
          parsed.students.some((s) => String(s.idProof || '').includes('Aadhaar •••• '));
        if (hadMaskedSeedAadhaar) {
          parsed.students = parsed.students.map((s, idx) => {
            const m = String(s.idProof || '').match(/^Aadhaar •••• (\d{4})$/);
            return m ? { ...s, idProof: formatSeedAadhaar(idx, m[1]) } : s;
          });
        }
        const beforeCount = Array.isArray(parsed.comps) ? parsed.comps.length : 0;
        const hadUnmarkedResolved =
          Array.isArray(parsed.comps) &&
          parsed.comps.some((c) => c.status === 'Resolved' && !c.resolvedAt);
        parsed.comps = normalizeComplaints(parsed.comps);
        const beforeAttCount = Array.isArray(parsed.att) ? parsed.att.length : 0;
        parsed.att = normalizeAttendance(parsed.att);
        if (
          parsed.comps.length !== beforeCount ||
          parsed.att.length !== beforeAttCount ||
          hadUnmarkedResolved ||
          hadMaskedSeedAadhaar ||
          migratedRules
        ) {
          saveState(parsed);
        }
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  const seeded = createSeedData();
  saveState(seeded);
  return seeded;
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

export const getPlan = (plans, id) => plans.find((p) => p.id == id);
export const isActive = (s) => diffDays(s.end) >= 0;
export const shiftsOverlap = (a, b) =>
  a === 'all' || b === 'all' || a === 'full' || b === 'full' || a === b;

export const getStatus = (s) => {
  const d = diffDays(s.end);
  if (d < 0) return ['Expired', 'rd'];
  if (d <= 7) return ['Ends ' + (d ? 'in ' + d + 'd' : 'today'), 'am'];
  return ['Active', 'gn'];
};

export const getOccupant = (students, plans, q, sh, walkins = []) => {
  const stu = students.find(
    (s) =>
      s.seat === q &&
      isActive(s) &&
      shiftsOverlap(getPlan(plans, s.plan)?.shift, sh)
  );
  if (stu) return stu;

  const todayStr = today();
  const wk = (walkins || []).find(
    (w) =>
      w.seat === q &&
      w.status === 'seated' &&
      w.date === todayStr &&
      shiftsOverlap(w.shift || 'full', sh)
  );
  return wk ? { ...wk, isWalkin: true, end: wk.date } : null;
};

export const getFreeSeats = (seats, students, plans, sh, walkins = []) =>
  seats.filter((q) => !getOccupant(students, plans, q, sh, walkins));

export const getSeatPlans = (plans) => plans.filter((p) => p.type === 'seat');

export const ini = (n) =>
  n
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

export const inr = (n) => '₹' + n.toLocaleString('en-IN');

export const tm = (t) =>
  new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

export const remUrl = (s, plan) =>
  `https://wa.me/91${s.phone}?text=${encodeURIComponent(
    `Hi ${s.name}, your library plan (${plan.name}) ends on ${s.end}. Please renew to keep your seat.`
  )}`;

export const W = (w) => String(w % 1e6).padStart(6, '0');
export const curW = () => Math.floor(Date.now() / 3e4);

export const getLast6Months = () => {
  const mo = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - i);
    mo.push(d.toISOString().slice(0, 7));
  }
  return mo;
};

