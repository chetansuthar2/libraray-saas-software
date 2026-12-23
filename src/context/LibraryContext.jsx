import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import {
  AT,
  SAT,
  ST,
  SH,
  today,
  fmt,
  addDays,
  diffDays,
  rp,
  uid,
  getPlan,
  isActive,
  isAddonActive,
  tm,
  W,
  curW,
  generateSeats,
  extractQrFromUrl,
  parseQrPayload,
  getOccupant,
  defaultTimeSlotForShift,
  getShiftFromTimeSlot,
  normalizeAttendance,
  normalizeComplaints,
  syncNotificationsForState,
  RESOLVED_RETENTION_MS,
} from '../utils/library';
import {
  SAAS_REGISTRY_KEY,
  SAAS_SESSION_KEY,
  cleanupRemovedTenantsFromStorage,
  createBlankTenantData,
  createEmptyShellState,
  deleteTenantStorage,
  findStudentAcrossTenants,
  getSaasPlan,
  getTenantEffectiveStatus,
  getTenantStorageKey,
  loadPendingQr,
  loadSaasRegistry,
  loadSaasSession,
  loadTenantState,
  makePrefix,
  normalizeTenantState,
  savePendingQr,
  saveSaasRegistry,
  saveSaasSession,
  saveTenantState,
  slugify,
} from '../utils/saas';
import { buildFormattedLoginText } from '../utils/receiptPdf';
import { sendWelcomeStudentEmail, sendTenantWelcomeEmail } from '../utils/emailService';
import {
  deleteTenantInDb,
  fetchDbBootstrap,
  fetchTenantFromDb,
  loginWithServer,
  logoutOnServer,
  seedDbBootstrap,
  sendStudentAction,
  syncAdminProfileToDb,
  syncRegistryToDb,
  syncTenantToDb,
} from '../utils/dbSync';
import { createDefaultSaasRegistry } from '../utils/saas';

const LibraryContext = createContext(null);

export function LibraryProvider({ children }) {
  const [saasRegistry, setSaasRegistry] = useState(() => loadSaasRegistry());
  const [session, setSession] = useState(() => loadSaasSession());
  const [saasModal, setSaasModal] = useState(null);
  const [saasVersion, setSaasVersion] = useState(0);

  const initialTenant = (() => {
    const reg = loadSaasRegistry();
    const sess = loadSaasSession();
    if (sess?.tenantId) {
      return reg.tenants.find((t) => t.id === sess.tenantId) || reg.tenants[0] || null;
    }
    return reg.tenants[0] || null;
  })();

  const [activeTenantId, setActiveTenantId] = useState(() => initialTenant?.id || null);
  const [state, setState] = useState(() => {
    const sess = loadSaasSession();
    const base = initialTenant ? loadTenantState(initialTenant) : createEmptyShellState();
    return { ...base, sess: sess || null };
  });
  const [view, setViewState] = useState(() => {
    const sess = loadSaasSession();
    if (sess?.role === 'superadmin') return 'sa_dash';
    if (sess?.role === 'student') return 'home';
    return 'dash';
  });
  const [hourOverride, setHourOverride] = useState(null);
  const [pick, setPick] = useState(null);
  const [seatShift, setSeatShift] = useState('day');
  const [loginRole, setLoginRole] = useState('student');
  const [histMonth, setHistMonth] = useState(() => today().slice(0, 7));
  const [generatedPw, setGeneratedPw] = useState(() => rp());
  const [modal, setModal] = useState(null);
  const [welcomeEmailStatus, setWelcomeEmailStatus] = useState(null);
  const [tenantEmailStatus, setTenantEmailStatus] = useState(null);
  const [profileStudentId, setProfileStudentId] = useState(null);
  const [toastMsg, setToastMsg] = useState('');
  const [tick, setTick] = useState(0);
  const [pendingQr, setPendingQrState] = useState(() => {
    const fromUrl =
      typeof window !== 'undefined' ? extractQrFromUrl(window.location.search) : null;
    return fromUrl || loadPendingQr();
  });
  const [qrResultPopup, setQrResultPopup] = useState(null);
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem('lib3_theme');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // ignore
    }
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });
  const toastTimer = useRef(null);
  const lastMonthRef = useRef(today().slice(0, 7));
  const dbHydratedRef = useRef(false);
  const bootstrapPromiseRef = useRef(null);
  const skipNextRegistrySyncRef = useRef(false);
  const skipNextTenantSyncRef = useRef(false);
  const tenantSyncTimerRef = useRef(null);
  const registrySyncTimerRef = useRef(null);

  const setPendingQr = useCallback((val) => {
    const clean = val ? String(val).trim() : null;
    setPendingQrState(clean);
    savePendingQr(clean);
  }, []);

  const clearPendingQr = useCallback(() => {
    setPendingQrState(null);
    savePendingQr(null);
  }, []);

  // Capture QR query parameters from phone camera scan & clean browser URL bar
  useEffect(() => {
    const syncFromUrl = () => {
      const fromUrl = extractQrFromUrl(window.location.search);
      if (fromUrl) {
        setPendingQr(fromUrl);
        setQrResultPopup(null);
        const cleanUrl = window.location.pathname + (window.location.hash || '');
        window.history.replaceState({}, '', cleanUrl);
      }
    };
    syncFromUrl();
    window.addEventListener('popstate', syncFromUrl);
    return () => window.removeEventListener('popstate', syncFromUrl);
  }, [setPendingQr]);

  // Keep session, registry, and tenant attendance synced across browser tabs
  useEffect(() => {
    const onStorage = (e) => {
      if (!e.key) return;
      if (e.key === SAAS_SESSION_KEY) {
        const nextSess = loadSaasSession();
        setSession(nextSess);
        if (!nextSess) {
          setState((prev) => ({ ...prev, sess: null }));
        } else {
          const reg = loadSaasRegistry();
          const targetTenant = nextSess.tenantId
            ? reg.tenants.find((t) => t.id === nextSess.tenantId)
            : null;
          if (targetTenant) {
            setActiveTenantId(targetTenant.id);
            const tState = loadTenantState(targetTenant);
            setState({ ...tState, sess: nextSess });
          } else {
            setState((prev) => ({ ...prev, sess: nextSess }));
          }
        }
        return;
      }
      if (e.key === SAAS_REGISTRY_KEY) {
        setSaasRegistry(loadSaasRegistry());
        return;
      }
      if (activeTenantId && e.key === getTenantStorageKey(activeTenantId) && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          const reg = loadSaasRegistry();
          const tenantObj = reg.tenants.find((t) => t.id === activeTenantId);
          const norm = normalizeTenantState(parsed, tenantObj);
          if (norm) {
            setState((prev) => ({ ...norm, sess: prev.sess }));
          }
        } catch {
          // ignore corrupted cross-tab payload
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [activeTenantId]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('lib3_theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const activeTenant =
    saasRegistry.tenants.find((t) => t.id === activeTenantId) || null;

  useEffect(() => {
    saveSaasRegistry(saasRegistry);
    if (!dbHydratedRef.current || session?.role !== 'superadmin') return;
    if (skipNextRegistrySyncRef.current) {
      skipNextRegistrySyncRef.current = false;
      return;
    }
    if (registrySyncTimerRef.current) clearTimeout(registrySyncTimerRef.current);
    registrySyncTimerRef.current = setTimeout(() => {
      syncRegistryToDb(saasRegistry);
    }, 250);
  }, [saasRegistry, session?.role]);

  useEffect(() => {
    saveSaasSession(session);
  }, [session]);

  useEffect(() => {
    if (activeTenantId && state) {
      saveTenantState(activeTenantId, state);
      if (
        !dbHydratedRef.current ||
        (session?.role !== 'admin' && session?.role !== 'superadmin')
      ) {
        return;
      }
      if (skipNextTenantSyncRef.current) {
        skipNextTenantSyncRef.current = false;
        return;
      }
      if (tenantSyncTimerRef.current) clearTimeout(tenantSyncTimerRef.current);
      tenantSyncTimerRef.current = setTimeout(() => {
        tenantSyncTimerRef.current = null;
        syncTenantToDb(activeTenantId, state);
      }, 250);
    }
  }, [state, activeTenantId, session?.role]);

  // Hydrate SaaS registry & tenant databases from MongoDB on startup (requires valid HttpOnly session)
  useEffect(() => {
    let alive = true;
    const run = (async () => {
      const boot = await fetchDbBootstrap();
      if (!alive) return;

      if (boot?.unauthorized) {
        cleanupRemovedTenantsFromStorage([]);
        saveSaasRegistry(createDefaultSaasRegistry());
        saveSaasSession(null);
        setSession(null);
        setActiveTenantId(null);
        setSaasRegistry(createDefaultSaasRegistry());
        setState({ ...createEmptyShellState(), sess: null });
        dbHydratedRef.current = true;
        return;
      }

      if (!boot?.ok) return;

      if (!boot.initialized || !boot.registry) {
        const localReg = loadSaasRegistry();
        const tenantsData = {};
        (localReg.tenants || []).forEach((t) => {
          tenantsData[t.id] = loadTenantState(t);
        });
        await seedDbBootstrap(localReg, tenantsData);
        if (alive) dbHydratedRef.current = true;
        return;
      }

      const rawReg = boot.registry;
      const activeIds = new Set((rawReg.tenants || []).map((t) => t.id));
      const remoteReg = {
        ...rawReg,
        saasPayments: (rawReg.saasPayments || []).filter(
          (p) => !p?.tenantId || activeIds.has(p.tenantId)
        ),
      };
      const remoteTenants = boot.tenantsData || {};
      cleanupRemovedTenantsFromStorage((remoteReg.tenants || []).map((t) => t.id));
      saveSaasRegistry(remoteReg);
      (remoteReg.tenants || []).forEach((t) => {
        if (remoteTenants[t.id]) {
          const norm = normalizeTenantState(remoteTenants[t.id], t);
          if (norm) saveTenantState(t.id, norm);
        }
      });

      const curSess = boot.session || loadSaasSession();
      if (curSess) {
        setSession(curSess);
      }
      const targetTenant =
        (curSess?.tenantId &&
          (remoteReg.tenants || []).find((t) => t.id === curSess.tenantId)) ||
        (remoteReg.tenants || [])[0] ||
        null;

      skipNextRegistrySyncRef.current = true;
      setSaasRegistry(remoteReg);

      if (targetTenant) {
        const rawTenant = remoteTenants[targetTenant.id];
        const nextTenantState = rawTenant
          ? normalizeTenantState(rawTenant, targetTenant) || loadTenantState(targetTenant)
          : loadTenantState(targetTenant);
        skipNextTenantSyncRef.current = true;
        setActiveTenantId(targetTenant.id);
        setState({ ...nextTenantState, sess: curSess || null });
      } else {
        const keepSess = curSess?.role === 'superadmin' ? curSess : null;
        if (!keepSess && curSess) {
          setSession(null);
          saveSaasSession(null);
        }
        skipNextTenantSyncRef.current = true;
        setActiveTenantId(null);
        setState({ ...createEmptyShellState(), sess: keepSess });
      }

      dbHydratedRef.current = true;
    })();
    bootstrapPromiseRef.current = run;
    return () => {
      alive = false;
    };
  }, []);

  // Refresh active tenant from MongoDB when tab regains focus (keeps PC admin & phone student synced)
  useEffect(() => {
    const refreshOnFocus = async () => {
      if (!dbHydratedRef.current || !activeTenantId || tenantSyncTimerRef.current) return;
      const res = await fetchTenantFromDb(activeTenantId);
      if (!res.ok || !res.data) return;
      const tenantObj = saasRegistry.tenants.find((t) => t.id === activeTenantId);
      const norm = normalizeTenantState(res.data, tenantObj);
      if (!norm) return;
      skipNextTenantSyncRef.current = true;
      setState((prev) => ({ ...norm, sess: prev.sess }));
    };
    window.addEventListener('focus', refreshOnFocus);
    return () => window.removeEventListener('focus', refreshOnFocus);
  }, [activeTenantId, saasRegistry.tenants]);

  const refreshFromDb = useCallback(async () => {
    const boot = await fetchDbBootstrap();
    if (!boot?.ok || !boot.initialized || !boot.registry) return false;
    const rawReg = boot.registry;
    const activeIds = new Set((rawReg.tenants || []).map((t) => t.id));
    const remoteReg = {
      ...rawReg,
      saasPayments: (rawReg.saasPayments || []).filter(
        (p) => !p?.tenantId || activeIds.has(p.tenantId)
      ),
    };
    const remoteTenants = boot.tenantsData || {};
    cleanupRemovedTenantsFromStorage((remoteReg.tenants || []).map((t) => t.id));
    saveSaasRegistry(remoteReg);
    (remoteReg.tenants || []).forEach((t) => {
      if (remoteTenants[t.id]) {
        const norm = normalizeTenantState(remoteTenants[t.id], t);
        if (norm) saveTenantState(t.id, norm);
      }
    });
    skipNextRegistrySyncRef.current = true;
    setSaasRegistry(remoteReg);
    dbHydratedRef.current = true;
    return true;
  }, []);

  // Sync rule-based student reminders & admin expiry notifications whenever students or rules update
  useEffect(() => {
    const res = syncNotificationsForState(state);
    if (res.changed) {
      setState((prev) => ({
        ...prev,
        notifications: res.notifications,
      }));
    }
  }, [state.students, state.plans, state.reminderRules]);

  // Automatically remove complaints 2 days after being marked Resolved (both UI & DB)
  useEffect(() => {
    const prune = () => {
      const now = Date.now();
      const hasExpired = state.comps.some(
        (c) =>
          c.status === 'Resolved' &&
          c.resolvedAt &&
          now - c.resolvedAt >= RESOLVED_RETENTION_MS
      );
      if (hasExpired) {
        setState((prev) => ({
          ...prev,
          comps: normalizeComplaints(prev.comps, now),
        }));
      }
    };
    prune();
    const id = setInterval(prune, 60000);
    return () => clearInterval(id);
  }, [state.comps]);

  // Automatically remove previous months' attendance records from both UI & localStorage DB
  useEffect(() => {
    const pruneAttendance = () => {
      const curMonth = today().slice(0, 7);
      if (curMonth !== lastMonthRef.current) {
        lastMonthRef.current = curMonth;
        setHistMonth(curMonth);
      }
      const hasExpiredAtt = (state.att || []).some(
        (x) => !x?.in || fmt(x.in).slice(0, 7) < curMonth
      );
      if (hasExpiredAtt) {
        setState((prev) => ({
          ...prev,
          att: normalizeAttendance(prev.att),
        }));
      }
    };
    pruneAttendance();
    const id = setInterval(pruneAttendance, 60000);
    return () => clearInterval(id);
  }, [state.att]);

  // Keep current view valid for current session role
  useEffect(() => {
    if (!state.sess) return;
    if (state.sess.role === 'superadmin') {
      if (!SAT[view]) setViewState('sa_dash');
      return;
    }
    if (state.sess.role === 'admin' && view === 'stu_profile') return;
    const tabs = state.sess.role === 'admin' ? AT : ST;
    if (!tabs[view]) {
      setViewState(Object.keys(tabs)[0]);
    }
  }, [state.sess, view]);

  // Refresh rotating 30-second QR/desk code on attendance/scan views
  useEffect(() => {
    const id = setInterval(() => {
      if (state.sess && (view === 'att' || view === 'scan')) {
        setTick((t) => t + 1);
      }
    }, 30000);
    return () => clearInterval(id);
  }, [state.sess, view]);

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => {
      setToastMsg('');
    }, 2800);
  }, []);

  // Automatically route scanned QR to student panel (or warn if signed in as admin)
  useEffect(() => {
    if (!pendingQr || !state.sess) return;
    if (state.sess.role === 'student') {
      if (view !== 'home' && view !== 'scan') {
        setViewState('home');
      }
      return;
    }
    showToast('Signed in as Admin. Log in as a Student to mark Seat QR Entry/Exit.');
    clearPendingQr();
  }, [pendingQr, state.sess, view, showToast, clearPendingQr]);

  const closeModal = useCallback(() => setModal(null), []);

  const setView = useCallback((nextView) => {
    setViewState(nextView);
    setPick(null);
    window.scrollTo(0, 0);
  }, []);

  const getHour = useCallback(() => {
    return hourOverride ?? new Date().getHours();
  }, [hourOverride]);

  const currentStudent =
    state.sess?.role === 'student'
      ? state.students.find(
          (s) =>
            s.id === state.sess.id ||
            (state.sess.uid && s.uid === state.sess.uid) ||
            (state.sess.phone && s.phone === state.sess.phone)
        ) || null
      : null;

  const login = useCallback(
    async (username, password, roleOverride) => {
      const u = String(username || '').trim();
      const w = String(password || '');

      if (!u || !w) {
        showToast('Please enter your ID / email and password');
        return false;
      }

      // Primary: Authenticate directly on server (issues HttpOnly signed cookie & scoped data)
      const srv = await loginWithServer(u, w, roleOverride || '');
      if (!srv.offline) {
        if (!srv.ok || !srv.session) {
          showToast(srv.error || 'Wrong ID, email or password');
          return false;
        }
        const srvSess = srv.session;
        const srvReg = srv.registry;
        const srvTenants = srv.tenantsData || {};
        if (srvReg) {
          cleanupRemovedTenantsFromStorage((srvReg.tenants || []).map((t) => t.id));
          saveSaasRegistry(srvReg);
          (srvReg.tenants || []).forEach((t) => {
            if (srvTenants[t.id]) {
              const norm = normalizeTenantState(srvTenants[t.id], t);
              if (norm) saveTenantState(t.id, norm);
            }
          });
          skipNextRegistrySyncRef.current = true;
          setSaasRegistry(srvReg);
        }
        dbHydratedRef.current = true;

        if (srvSess.role === 'superadmin') {
          const firstTenant = (srvReg?.tenants || [])[0] || null;
          const firstState = firstTenant
            ? normalizeTenantState(srvTenants[firstTenant.id], firstTenant) ||
              loadTenantState(firstTenant)
            : createEmptyShellState();
          skipNextTenantSyncRef.current = true;
          setActiveTenantId(firstTenant?.id || null);
          setSession(srvSess);
          setState({ ...firstState, sess: srvSess });
          setViewState('sa_dash');
          setPick(null);
          setSaasVersion((v) => v + 1);
          return true;
        }

        const myTenant =
          (srvReg?.tenants || []).find((t) => t.id === srvSess.tenantId) || null;
        const myRawState = myTenant ? srvTenants[myTenant.id] : null;
        const myState = myRawState
          ? normalizeTenantState(myRawState, myTenant) || createEmptyShellState()
          : myTenant
          ? loadTenantState(myTenant)
          : createEmptyShellState();

        skipNextTenantSyncRef.current = true;
        setActiveTenantId(myTenant?.id || srvSess.tenantId || null);
        setSession(srvSess);
        setState({ ...myState, sess: srvSess });
        setPick(null);

        if (srvSess.role === 'admin') {
          setLoginRole('admin');
          setViewState('dash');
        } else {
          setLoginRole('student');
          const stu = (myState.students || []).find((s) => s.id === srvSess.id);
          const plan = stu ? getPlan(myState.plans, stu.plan) : null;
          if (plan?.shift) setSeatShift(plan.shift);
          setViewState('home');
        }
        return true;
      }

      if (!dbHydratedRef.current && bootstrapPromiseRef.current) {
        await bootstrapPromiseRef.current.catch(() => {});
      }
      const reg = dbHydratedRef.current ? loadSaasRegistry() : saasRegistry;

      const uLower = u.toLowerCase();
      const matchesSuperAdmin = (saObj) => {
        if (!saObj || w !== saObj.pw) return false;
        const uname = String(saObj.username || 'superadmin').trim().toLowerCase();
        const uemail = String(saObj.email || '').trim().toLowerCase();
        return uLower === uname || (Boolean(uemail) && uLower === uemail);
      };
      const matchesTenantAdmin = (t) => {
        if (!t || t.adminPw !== w) return false;
        const uname = String(t.adminUsername || '').trim().toLowerCase();
        const temail = String(t.email || '').trim().toLowerCase();
        return (
          uLower === uname ||
          String(t.phone || '').trim() === u ||
          (Boolean(temail) && uLower === temail)
        );
      };

      // 1. Check Super Admin (Main Admin)
      if (!roleOverride && matchesSuperAdmin(reg.superAdmin)) {
        const saSess = { role: 'superadmin' };
        setSession(saSess);
        setState((prev) => ({ ...prev, sess: saSess }));
        setViewState('sa_dash');
        setPick(null);
        setSaasVersion((v) => v + 1);
        return true;
      }

      const verifyAdminAccess = (tenant) => {
        const eff = getTenantEffectiveStatus(tenant);
        if (eff === 'suspended') {
          showToast(
            `Admin account is blocked for ${tenant.name}. Contact Main Admin (${reg.supportPhone}).`
          );
          return false;
        }
        if (eff === 'expired') {
          showToast(
            `Subscription expired for ${tenant.name}. Contact Main Admin (${reg.supportPhone}).`
          );
          return false;
        }
        return true;
      };

      const enterTenantAsAdmin = (tenant) => {
        const tState = loadTenantState(tenant);
        const admSess = { role: 'admin', tenantId: tenant.id };
        setLoginRole('admin');
        setActiveTenantId(tenant.id);
        setSession(admSess);
        setState({ ...tState, sess: admSess });
        setViewState('dash');
        setPick(null);
        return true;
      };

      const enterTenantAsStudent = (tenant, stu) => {
        const tState = loadTenantState(tenant);
        const plan = getPlan(tState.plans, stu.plan);
        const stuSess = {
          role: 'student',
          tenantId: tenant.id,
          id: stu.id,
          uid: stu.uid,
          phone: stu.phone,
        };
        setLoginRole('student');
        setActiveTenantId(tenant.id);
        setSession(stuSess);
        setState({ ...tState, sess: stuSess });
        setViewState('home');
        if (plan?.shift) setSeatShift(plan.shift);
        setPick(null);
        return true;
      };

      // Explicit role override path (legacy demoLogin compatibility)
      if (roleOverride === 'admin') {
        const matchTenant = reg.tenants.find((t) => matchesTenantAdmin(t));
        if (!matchTenant) {
          showToast('Wrong username or password');
          return false;
        }
        if (!verifyAdminAccess(matchTenant)) return false;
        return enterTenantAsAdmin(matchTenant);
      }

      // 2. Auto-detect any Library Admin across all SaaS tenants
      const matchedTenantAdmin = reg.tenants.find((t) => matchesTenantAdmin(t));
      if (matchedTenantAdmin) {
        if (!verifyAdminAccess(matchedTenantAdmin)) return false;
        return enterTenantAsAdmin(matchedTenantAdmin);
      }

      // 3. Auto-detect any Student across all SaaS tenants
      // Students keep full access (login, QR scan, seat chart, etc.) even if admin is blocked.
      const matchedStudentHit = findStudentAcrossTenants(reg.tenants, u, w);
      if (matchedStudentHit) {
        return enterTenantAsStudent(matchedStudentHit.tenant, matchedStudentHit.student);
      }

      // 4. Refresh once from MongoDB in case an account was just created on another device
      const freshBoot = await fetchDbBootstrap();
      if (freshBoot?.ok && freshBoot.initialized && freshBoot.registry) {
        const freshReg = freshBoot.registry;
        const freshTenants = freshBoot.tenantsData || {};
        saveSaasRegistry(freshReg);
        (freshReg.tenants || []).forEach((t) => {
          if (freshTenants[t.id]) {
            const norm = normalizeTenantState(freshTenants[t.id], t);
            if (norm) saveTenantState(t.id, norm);
          }
        });
        skipNextRegistrySyncRef.current = true;
        setSaasRegistry(freshReg);
        dbHydratedRef.current = true;

        if (!roleOverride && matchesSuperAdmin(freshReg.superAdmin)) {
          const saSess = { role: 'superadmin' };
          setSession(saSess);
          setState((prev) => ({ ...prev, sess: saSess }));
          setViewState('sa_dash');
          setPick(null);
          setSaasVersion((v) => v + 1);
          return true;
        }

        const freshAdmin = freshReg.tenants.find((t) => matchesTenantAdmin(t));
        if (freshAdmin && (!roleOverride || roleOverride === 'admin')) {
          if (!verifyAdminAccess(freshAdmin)) return false;
          return enterTenantAsAdmin(freshAdmin);
        }

        if (roleOverride !== 'admin') {
          const freshStuHit = findStudentAcrossTenants(freshReg.tenants, u, w);
          if (freshStuHit) {
            return enterTenantAsStudent(freshStuHit.tenant, freshStuHit.student);
          }
        }
      }

      showToast('Wrong ID, username or password');
      return false;
    },
    [saasRegistry, showToast]
  );

  const demoLogin = useCallback(
    (role) => {
      setLoginRole(role);
      const primary = saasRegistry.tenants[0];
      if (!primary) return;
      const u = role === 'admin' ? primary.adminUsername : 'LIB1002';
      const w = role === 'admin' ? primary.adminPw : 'pass123';
      login(u, w, role);
    },
    [login, saasRegistry.tenants]
  );

  const logout = useCallback(() => {
    logoutOnServer();
    setSession(null);
    saveSaasSession(null);
    cleanupRemovedTenantsFromStorage([]);
    const cleanReg = createDefaultSaasRegistry();
    saveSaasRegistry(cleanReg);
    skipNextRegistrySyncRef.current = true;
    setSaasRegistry(cleanReg);
    skipNextTenantSyncRef.current = true;
    setActiveTenantId(null);
    setState({ ...createEmptyShellState(), sess: null });
    clearPendingQr();
    setQrResultPopup(null);
    setModal(null);
    setSaasModal(null);
    setPick(null);
    setSaasVersion((v) => v + 1);
  }, [clearPendingQr]);

  const resetData = useCallback(() => {
    if (!activeTenant) return;
    const restored = createBlankTenantData(
      activeTenant,
      Math.min(24, activeTenant.maxSeats || 24)
    );
    restored.adminPw = activeTenant.adminPw;
    saveTenantState(activeTenant.id, restored);
    setState({ ...restored, sess: session });
    setPick(null);
    setModal(null);
    setSaasVersion((v) => v + 1);
    showToast('Library data reset');
  }, [activeTenant, session, showToast]);

  // --- Super Admin Multi-Tenant Actions ---
  const openSaasModal = useCallback((payload) => setSaasModal(payload), []);
  const closeSaasModal = useCallback(() => setSaasModal(null), []);

  const impersonateTenant = useCallback(
    (tenantId) => {
      const target = saasRegistry.tenants.find((t) => t.id === tenantId);
      if (!target) return;
      const tState = loadTenantState(target);
      const impSess = { role: 'admin', tenantId: target.id, impersonating: true };
      setActiveTenantId(target.id);
      setSession(impSess);
      setState({ ...tState, sess: impSess });
      setViewState('dash');
      setPick(null);
      showToast(`Viewing ${target.name} as Main Admin`);
    },
    [saasRegistry.tenants, showToast]
  );

  const exitImpersonation = useCallback(() => {
    const saSess = { role: 'superadmin' };
    setSession(saSess);
    setState((prev) => ({ ...prev, sess: saSess }));
    setViewState('sa_libs');
    setPick(null);
    setModal(null);
    setSaasVersion((v) => v + 1);
    showToast('Returned to Super Admin panel');
  }, [showToast]);

  const createTenant = useCallback(
    ({
      name,
      ownerName,
      phone,
      email,
      city,
      adminUsername,
      adminPw,
      studentPrefix,
      planId,
      monthlyFee,
      maxSeats,
      maxStudents,
      status = 'active',
      days = 30,
      seatCount = 24,
      notes = '',
      recordPayment = false,
      payMode = 'UPI',
    }) => {
      const cleanName = String(name || '').trim();
      const cleanUser = String(adminUsername || '').trim().toLowerCase();
      const cleanPw = String(adminPw || '').trim();
      const cleanPhone = String(phone || '').trim();
      if (!cleanName) {
        showToast('Enter library name');
        return null;
      }
      if (!cleanUser || cleanUser.length < 3) {
        showToast('Admin username must be at least 3 characters');
        return null;
      }
      if (cleanPw.length < 4) {
        showToast('Admin password must be at least 4 characters');
        return null;
      }
      if (cleanUser === String(saasRegistry.superAdmin?.username || 'superadmin').toLowerCase()) {
        showToast('That username is reserved for Main Admin');
        return null;
      }
      if (
        saasRegistry.tenants.some(
          (t) => String(t.adminUsername || '').toLowerCase() === cleanUser
        )
      ) {
        showToast('Admin username is already used by another library');
        return null;
      }

      const plan = getSaasPlan(saasRegistry.saasPlans, planId);
      const id = `lib_${slugify(cleanName)}_${Math.random().toString(36).slice(2, 6)}`;
      const prefix = makePrefix(studentPrefix || cleanName);
      const durationDays = Math.max(1, Number(days) || plan.days || 30);
      const resolvedFee =
        monthlyFee !== undefined && monthlyFee !== ''
          ? Math.max(0, Number(monthlyFee) || 0)
          : Number(plan.price) || 0;
      const resolvedMaxSeats =
        maxSeats !== undefined && maxSeats !== ''
          ? Math.max(1, Number(maxSeats) || 40)
          : Number(plan.maxSeats) || 40;
      const resolvedMaxStudents =
        maxStudents !== undefined && maxStudents !== ''
          ? Math.max(1, Number(maxStudents) || 100)
          : Number(plan.maxStudents) || 100;
      const newTenant = {
        id,
        name: cleanName,
        slug: slugify(cleanName),
        ownerName: String(ownerName || '').trim() || 'Library Owner',
        phone: cleanPhone,
        email: String(email || '').trim(),
        city: String(city || '').trim(),
        adminUsername: cleanUser,
        adminPw: cleanPw,
        studentPrefix: prefix,
        planId: plan.id,
        monthlyFee: resolvedFee,
        maxSeats: resolvedMaxSeats,
        maxStudents: resolvedMaxStudents,
        status,
        createdAt: today(),
        expiresAt: addDays(today(), durationDays),
        isPrimary: false,
        notes: String(notes || '').trim(),
      };

      const blankData = createBlankTenantData(newTenant, Math.min(seatCount || 24, newTenant.maxSeats));
      saveTenantState(newTenant.id, blankData);
      if (dbHydratedRef.current) {
        syncTenantToDb(newTenant.id, blankData);
      }

      setSaasRegistry((prev) => {
        const nextPayments = [...(prev.saasPayments || [])];
        let nextSpid = prev.spid || 1;
        if (recordPayment && resolvedFee > 0) {
          nextPayments.unshift({
            id: nextSpid++,
            tenantId: newTenant.id,
            tenantName: newTenant.name,
            planName: plan.name,
            amt: resolvedFee,
            days: durationDays,
            date: today(),
            mode: payMode,
            note: 'Initial onboarding payment',
          });
        }
        return {
          ...prev,
          tenants: [newTenant, ...prev.tenants],
          saasPayments: nextPayments,
          spid: nextSpid,
        };
      });
      setSaasVersion((v) => v + 1);
      showToast(`${newTenant.name} created successfully`);

      // Automatically send onboarding email to library owner if email is provided
      if (newTenant.email && newTenant.email.includes('@')) {
        setTenantEmailStatus({
          tenantId: newTenant.id,
          status: 'sending',
          to: newTenant.email,
          message: `Sending plan & login details to ${newTenant.email}...`,
        });
        sendTenantWelcomeEmail({
          tenant: newTenant,
          plan,
          durationDays,
          platformName: saasRegistry.platformName || 'Library ERP',
          supportPhone: saasRegistry.supportPhone || '',
          supportEmail: saasRegistry.superAdmin?.email || '',
          portalUrl: window.location.origin,
        }).then((res) => {
          if (res.ok) {
            setTenantEmailStatus({
              tenantId: newTenant.id,
              status: 'sent',
              to: res.to || newTenant.email,
              message: `Plan, features & credentials emailed to ${res.to || newTenant.email}`,
            });
            showToast(`Onboarding email sent to ${res.to || newTenant.email}`);
          } else {
            setTenantEmailStatus({
              tenantId: newTenant.id,
              status: 'error',
              to: newTenant.email,
              message: res.error || 'Could not send onboarding email.',
            });
            showToast(res.error || 'Could not send onboarding email.');
          }
        });
      }

      return newTenant;
    },
    [saasRegistry, showToast]
  );

  const resendTenantWelcomeEmail = useCallback(
    async (tenantId) => {
      const t = saasRegistry.tenants.find((x) => x.id === tenantId);
      if (!t || !t.email || !t.email.includes('@')) {
        showToast('No valid email address found for this library.');
        return;
      }
      const plan = getSaasPlan(saasRegistry.saasPlans, t.planId);
      const durationDays =
        t.createdAt && t.expiresAt
          ? Math.max(1, diffDays(t.expiresAt) - diffDays(t.createdAt))
          : plan.days || 30;
      setTenantEmailStatus({
        tenantId: t.id,
        status: 'sending',
        to: t.email,
        message: `Sending plan & login details to ${t.email}...`,
      });
      const res = await sendTenantWelcomeEmail({
        tenant: t,
        plan,
        durationDays,
        platformName: saasRegistry.platformName || 'Library ERP',
        supportPhone: saasRegistry.supportPhone || '',
        supportEmail: saasRegistry.superAdmin?.email || '',
        portalUrl: window.location.origin,
      });
      if (res.ok) {
        setTenantEmailStatus({
          tenantId: t.id,
          status: 'sent',
          to: res.to || t.email,
          message: `Plan, features & credentials emailed to ${res.to || t.email}`,
        });
        showToast(`Onboarding email sent to ${res.to || t.email}`);
      } else {
        setTenantEmailStatus({
          tenantId: t.id,
          status: 'error',
          to: t.email,
          message: res.error || 'Could not send onboarding email.',
        });
        showToast(res.error || 'Could not send onboarding email.');
      }
    },
    [saasRegistry, showToast]
  );

  const updateTenant = useCallback(
    (tenantId, updates) => {
      const existing = saasRegistry.tenants.find((t) => t.id === tenantId);
      if (!existing) return false;
      const nextUser =
        updates.adminUsername !== undefined
          ? String(updates.adminUsername).trim().toLowerCase()
          : existing.adminUsername;
      if (
        nextUser === String(saasRegistry.superAdmin?.username || 'superadmin').toLowerCase() ||
        saasRegistry.tenants.some(
          (t) => t.id !== tenantId && String(t.adminUsername || '').toLowerCase() === nextUser
        )
      ) {
        showToast('That admin username is already taken');
        return false;
      }

      const plan = updates.planId
        ? getSaasPlan(saasRegistry.saasPlans, updates.planId)
        : null;

      const updated = {
        ...existing,
        ...updates,
        adminUsername: nextUser,
        studentPrefix: updates.studentPrefix
          ? makePrefix(updates.studentPrefix)
          : existing.studentPrefix,
        ...(plan && updates.applyPlanDefaults
          ? {
              planId: plan.id,
              monthlyFee: Number(updates.monthlyFee ?? plan.price),
              maxSeats: Number(updates.maxSeats ?? plan.maxSeats),
              maxStudents: Number(updates.maxStudents ?? plan.maxStudents),
            }
          : {}),
      };
      delete updated.applyPlanDefaults;

      setSaasRegistry((prev) => ({
        ...prev,
        tenants: prev.tenants.map((t) => (t.id === tenantId ? updated : t)),
      }));

      if (dbHydratedRef.current && session?.role === 'admin') {
        syncAdminProfileToDb(tenantId, updates);
      }

      // Sync admin password to tenant's isolated store immediately
      if (updates.adminPw && updates.adminPw !== existing.adminPw) {
        const tData = loadTenantState(updated);
        saveTenantState(tenantId, { ...tData, adminPw: updates.adminPw });
        if (activeTenantId === tenantId) {
          setState((prev) => ({ ...prev, adminPw: updates.adminPw }));
        }
      }

      setSaasVersion((v) => v + 1);
      showToast(`Updated ${updated.name}`);
      return true;
    },
    [saasRegistry, activeTenantId, showToast]
  );

  const renewTenant = useCallback(
    (tenantId, days = 30, amt = null, mode = 'UPI', note = 'Subscription renewal') => {
      const target = saasRegistry.tenants.find((t) => t.id === tenantId);
      if (!target) return false;
      const addD = Math.max(1, Number(days) || 30);
      const baseDate =
        target.expiresAt && diffDays(target.expiresAt) >= 0 ? target.expiresAt : today();
      const nextExpiry = addDays(baseDate, addD);
      const fee = amt !== null ? Number(amt) : Number(target.monthlyFee) || 0;
      const plan = getSaasPlan(saasRegistry.saasPlans, target.planId);

      setSaasRegistry((prev) => ({
        ...prev,
        tenants: prev.tenants.map((t) =>
          t.id === tenantId ? { ...t, status: 'active', expiresAt: nextExpiry } : t
        ),
        saasPayments:
          fee > 0
            ? [
                {
                  id: prev.spid || 1,
                  tenantId: target.id,
                  tenantName: target.name,
                  planName: plan.name,
                  amt: fee,
                  days: addD,
                  date: today(),
                  mode,
                  note,
                },
                ...(prev.saasPayments || []),
              ]
            : prev.saasPayments || [],
        spid: fee > 0 ? (prev.spid || 1) + 1 : prev.spid || 1,
      }));
      setSaasVersion((v) => v + 1);
      showToast(`${target.name} renewed till ${nextExpiry}`);
      return true;
    },
    [saasRegistry, showToast]
  );

  const toggleTenantStatus = useCallback(
    (tenantId) => {
      const target = saasRegistry.tenants.find((t) => t.id === tenantId);
      if (!target) return;
      const nextStatus = target.status === 'suspended' ? 'active' : 'suspended';
      setSaasRegistry((prev) => ({
        ...prev,
        tenants: prev.tenants.map((t) =>
          t.id === tenantId ? { ...t, status: nextStatus } : t
        ),
      }));
      setSaasVersion((v) => v + 1);
      showToast(
        nextStatus === 'suspended'
          ? `${target.name} admin blocked (students keep working)`
          : `${target.name} admin unblocked`
      );
    },
    [saasRegistry.tenants, showToast]
  );

  const deleteTenant = useCallback(
    (tenantId) => {
      const target = saasRegistry.tenants.find((t) => t.id === tenantId);
      if (!target) return;
      deleteTenantStorage(tenantId);
      if (dbHydratedRef.current) {
        deleteTenantInDb(tenantId);
      }
      const remainingTenants = saasRegistry.tenants.filter((t) => t.id !== tenantId);
      setSaasRegistry((prev) => ({
        ...prev,
        tenants: prev.tenants.filter((t) => t.id !== tenantId),
        saasPayments: (prev.saasPayments || []).filter((p) => p.tenantId !== tenantId),
      }));
      if (activeTenantId === tenantId) {
        const nextTenant = remainingTenants[0] || null;
        skipNextTenantSyncRef.current = true;
        setActiveTenantId(nextTenant?.id || null);
        setState((prev) => ({
          ...(nextTenant ? loadTenantState(nextTenant) : createEmptyShellState()),
          sess: prev.sess,
        }));
      }
      setSaasVersion((v) => v + 1);
      showToast(`${target.name} and all its data removed`);
    },
    [saasRegistry.tenants, activeTenantId, showToast]
  );

  const addSaasPlan = useCallback(
    ({ name, price, days, maxSeats, maxStudents, tagline }) => {
      const cleanName = String(name || '').trim();
      if (!cleanName) {
        showToast('Enter plan name');
        return false;
      }
      const id = `${slugify(cleanName)}_${Math.random().toString(36).slice(2, 5)}`;
      const newPlan = {
        id,
        name: cleanName,
        price: Math.max(0, Number(price) || 0),
        days: Math.max(1, Number(days) || 30),
        maxSeats: Math.max(1, Number(maxSeats) || 40),
        maxStudents: Math.max(1, Number(maxStudents) || 100),
        tagline: String(tagline || '').trim(),
      };
      setSaasRegistry((prev) => ({
        ...prev,
        saasPlans: [...prev.saasPlans, newPlan],
      }));
      showToast(`SaaS plan "${cleanName}" added`);
      return true;
    },
    [showToast]
  );

  const updateSaasPlan = useCallback(
    (planId, updates) => {
      setSaasRegistry((prev) => ({
        ...prev,
        saasPlans: prev.saasPlans.map((p) =>
          p.id === planId
            ? {
                ...p,
                ...updates,
                price: Math.max(0, Number(updates.price ?? p.price) || 0),
                days: Math.max(1, Number(updates.days ?? p.days) || 30),
                maxSeats: Math.max(1, Number(updates.maxSeats ?? p.maxSeats) || 40),
                maxStudents: Math.max(1, Number(updates.maxStudents ?? p.maxStudents) || 100),
              }
            : p
        ),
      }));
      showToast('SaaS plan updated');
      return true;
    },
    [showToast]
  );

  const deleteSaasPlan = useCallback(
    (planId) => {
      if (saasRegistry.tenants.some((t) => t.planId === planId)) {
        showToast('Cannot delete a plan currently used by a library');
        return false;
      }
      if (saasRegistry.saasPlans.length <= 1) {
        showToast('Keep at least one SaaS plan');
        return false;
      }
      setSaasRegistry((prev) => ({
        ...prev,
        saasPlans: prev.saasPlans.filter((p) => p.id !== planId),
      }));
      showToast('SaaS plan deleted');
      return true;
    },
    [saasRegistry.tenants, saasRegistry.saasPlans.length, showToast]
  );

  const addSaasPayment = useCallback(
    ({ tenantId, amt, mode = 'UPI', days = 30, note = '', extendExpiry = false }) => {
      const target = saasRegistry.tenants.find((t) => t.id === tenantId);
      if (!target) {
        showToast('Select a library');
        return false;
      }
      const amount = Number(amt) || 0;
      if (amount <= 0) {
        showToast('Enter a valid amount');
        return false;
      }
      if (extendExpiry) {
        return renewTenant(tenantId, days, amount, mode, note || 'Subscription payment');
      }
      const plan = getSaasPlan(saasRegistry.saasPlans, target.planId);
      setSaasRegistry((prev) => ({
        ...prev,
        saasPayments: [
          {
            id: prev.spid || 1,
            tenantId: target.id,
            tenantName: target.name,
            planName: plan.name,
            amt: amount,
            days: Number(days) || 30,
            date: today(),
            mode,
            note: String(note || '').trim() || 'SaaS fee payment',
          },
          ...(prev.saasPayments || []),
        ],
        spid: (prev.spid || 1) + 1,
      }));
      showToast('SaaS payment recorded');
      return true;
    },
    [saasRegistry, renewTenant, showToast]
  );

  const deleteSaasPayment = useCallback(
    (payId) => {
      setSaasRegistry((prev) => ({
        ...prev,
        saasPayments: (prev.saasPayments || []).filter((p) => p.id !== payId),
      }));
      showToast('Payment entry removed');
    },
    [showToast]
  );

  const updatePlatformSettings = useCallback(
    ({ platformName, supportPhone, superUsername, superPw, superName, superEmail }) => {
      const cleanUser = String(superUsername || '').trim().toLowerCase();
      const cleanPw = String(superPw || '').trim();
      if (cleanUser.length < 3) {
        showToast('Username must be at least 3 characters');
        return false;
      }
      if (cleanPw && cleanPw.length < 4) {
        showToast('Password must be at least 4 characters');
        return false;
      }
      if (
        saasRegistry.tenants.some(
          (t) => String(t.adminUsername || '').toLowerCase() === cleanUser
        )
      ) {
        showToast('Username conflicts with an existing library admin');
        return false;
      }
      setSaasRegistry((prev) => ({
        ...prev,
        platformName: String(platformName || 'Library ERP').trim() || 'Library ERP',
        supportPhone: String(supportPhone || '').trim(),
        superAdmin: {
          ...prev.superAdmin,
          name: String(superName ?? prev.superAdmin?.name ?? 'Main Admin').trim() || 'Main Admin',
          email: String(superEmail ?? prev.superAdmin?.email ?? '').trim(),
          username: cleanUser,
          ...(cleanPw ? { pw: cleanPw } : {}),
        },
      }));
      showToast('Profile updated');
      return true;
    },
    [saasRegistry.tenants, showToast]
  );

  const openReceipt = useCallback((payId, withCreds = false) => {
    setModal({ type: 'receipt', payId, withCreds });
  }, []);

  const openLoginInfo = useCallback(
    (studentId) => {
      const stu = state.students.find((x) => x.id === studentId);
      if (!stu) {
        showToast('Student not found');
        return;
      }
      const p = getPlan(state.plans, stu.plan);
      const text = buildFormattedLoginText(
        stu,
        p?.name || 'Membership Plan',
        window.location.origin,
        activeTenant
      );
      window.open(
        `https://wa.me/91${stu.phone}?text=${encodeURIComponent(text)}`,
        '_blank',
        'noopener,noreferrer'
      );
    },
    [state.students, state.plans, activeTenant, showToast]
  );

  const openRegisterModal = useCallback(() => {
    setModal({ type: 'register' });
  }, []);

  const openAddonModal = useCallback((studentId) => {
    setModal({ type: 'addon', studentId });
  }, []);

  const openPlanModal = useCallback(() => {
    setModal({ type: 'plan' });
  }, []);

  const openSeatLayoutModal = useCallback(() => {
    setModal({ type: 'seatLayout' });
  }, []);

  const openRuleModal = useCallback(() => {
    setModal({ type: 'rule' });
  }, []);

  const openEnquiryModal = useCallback(() => {
    setModal({ type: 'enquiry' });
  }, []);

  const openProfileModal = useCallback((studentId) => {
    setProfileStudentId(studentId);
    setViewState('stu_profile');
    setPick(null);
    window.scrollTo(0, 0);
  }, []);

  const addStudent = useCallback(
    ({ name, phone, email, addr, planId, timeSlot, idProof, startDate, payMode, password }) => {
      const n = name.trim();
      const ph = phone.trim();
      const em = email.trim();
      const ad = addr.trim();
      const idp = idProof.trim();
      const pw = password.trim();
      if (!n || !/^\d{10}$/.test(ph)) {
        showToast('Enter a name and a 10-digit mobile number');
        return;
      }
      if (!em) {
        showToast('Enter an email address');
        return;
      }
      if (!ad) {
        showToast('Enter an address');
        return;
      }
      if (!idp) {
        showToast('Enter ID proof details');
        return;
      }
      if (pw.length < 4) {
        showToast('Password needs at least 4 characters');
        return;
      }
      if (state.students.some((x) => x.phone === ph)) {
        showToast('This mobile number is already registered');
        return;
      }
      if (activeTenant?.maxStudents && state.students.length >= activeTenant.maxStudents) {
        showToast(
          `Student limit (${activeTenant.maxStudents}) reached for your ${activeTenant.planId} plan. Upgrade with Main Admin.`
        );
        return;
      }
      const p = getPlan(state.plans, planId);
      const st = startDate || today();
      const newId = state.sid;
      const payId = state.nid;
      const newStudent = {
        id: newId,
        uid: uid(newId, activeTenant?.studentPrefix || 'LIB'),
        pw,
        name: n,
        phone: ph,
        email: em,
        addr: ad,
        plan: p.id,
        timeSlot: timeSlot || defaultTimeSlotForShift(p.shift),
        idProof: idp,
        seat: '',
        start: st,
        end: addDays(st, p.days - 1),
        addons: [],
      };
      const newPay = {
        id: payId,
        sid: newStudent.id,
        name: newStudent.name,
        phone: newStudent.phone,
        email: newStudent.email,
        plan: p.name,
        amt: p.price,
        date: today(),
        mode: payMode,
      };
      setState((prev) => ({
        ...prev,
        students: [...prev.students, newStudent],
        pays: [...prev.pays, newPay],
        sid: prev.sid + 1,
        nid: prev.nid + 1,
      }));
      setGeneratedPw(rp());
      setModal({ type: 'receipt', payId, withCreds: true, plainPw: pw });

      // Automatically send welcome email + credentials + PDF receipt via SMTP mail server
      setWelcomeEmailStatus({
        payId,
        status: 'sending',
        to: newStudent.email,
        message: `Sending email & PDF receipt to ${newStudent.email}...`,
      });
      sendWelcomeStudentEmail({
        student: newStudent,
        pay: newPay,
        plan: p,
        tenant: activeTenant,
        portalUrl: window.location.origin,
      }).then((res) => {
        if (res.ok) {
          setWelcomeEmailStatus({
            payId,
            status: 'sent',
            to: res.to || newStudent.email,
            message: `Welcome email & receipt sent to ${res.to || newStudent.email}`,
          });
          showToast(`Welcome email & PDF receipt sent to ${res.to || newStudent.email}`);
        } else {
          setWelcomeEmailStatus({
            payId,
            status: 'error',
            to: newStudent.email,
            message: res.error || 'Email could not be sent.',
          });
          showToast(res.error || 'Email could not be sent.');
        }
      });
    },
    [state.students, state.plans, state.sid, state.nid, activeTenant, showToast]
  );

  const resendWelcomeEmail = useCallback(
    async (payId) => {
      const pay = state.pays.find((x) => x.id === payId);
      if (!pay) return;
      const stu = state.students.find((s) => s.id === pay.sid);
      if (!stu || !stu.email) {
        showToast('No email address found for this student.');
        return;
      }
      const pl =
        state.plans.find((x) => x.name === pay.plan) ||
        getPlan(state.plans, stu.plan);
      setWelcomeEmailStatus({
        payId,
        status: 'sending',
        to: stu.email,
        message: `Sending email & PDF receipt to ${stu.email}...`,
      });
      const res = await sendWelcomeStudentEmail({
        student: stu,
        pay,
        plan: pl,
        tenant: activeTenant,
        portalUrl: window.location.origin,
      });
      if (res.ok) {
        setWelcomeEmailStatus({
          payId,
          status: 'sent',
          to: res.to || stu.email,
          message: `Welcome email & receipt sent to ${res.to || stu.email}`,
        });
        showToast(`Email & PDF receipt sent to ${res.to || stu.email}`);
      } else {
        setWelcomeEmailStatus({
          payId,
          status: 'error',
          to: stu.email,
          message: res.error || 'Email could not be sent.',
        });
        showToast(res.error || 'Email could not be sent.');
      }
    },
    [state.pays, state.students, state.plans, activeTenant, showToast]
  );

  const renewStudent = useCallback(
    (id) => {
      const s = state.students.find((q) => q.id === id);
      if (!s) return;
      const p = getPlan(state.plans, s.plan);
      const base = diffDays(s.end) < 0 ? today() : addDays(s.end, 1);
      const newEnd = addDays(base, p.days - 1);
      const payId = state.nid;
      const newPay = {
        id: payId,
        sid: s.id,
        name: s.name,
        phone: s.phone,
        email: s.email,
        plan: p.name,
        amt: p.price,
        date: today(),
        mode: 'UPI',
      };
      setState((prev) => ({
        ...prev,
        students: prev.students.map((q) => (q.id === id ? { ...q, end: newEnd } : q)),
        pays: [...prev.pays, newPay],
        nid: prev.nid + 1,
      }));
      setModal({ type: 'receipt', payId, withCreds: false });
    },
    [state.students, state.plans, state.nid]
  );

  const giveAddon = useCallback(
    (sid, pid, mode) => {
      const s = state.students.find((q) => q.id === sid);
      const p = getPlan(state.plans, pid);
      if (!s || !p) return;

      const isOneTime = !p.days || p.days <= 0;
      const ex = s.addons.find((a) => a.plan == pid && isAddonActive(a));

      if (isOneTime && ex) {
        showToast(`${p.name} is already active for ${s.name}`);
        return;
      }

      let updatedAddons;
      if (ex) {
        updatedAddons = s.addons.map((a) =>
          a.plan == pid && isAddonActive(a) ? { ...a, end: addDays(a.end, p.days) } : a
        );
      } else {
        updatedAddons = [
          ...s.addons.filter((a) => a.plan != pid),
          {
            plan: Number(pid),
            end: isOneTime ? null : addDays(today(), p.days - 1),
            oneTime: isOneTime,
          },
        ];
      }

      const payId = state.nid;
      const newPay = {
        id: payId,
        sid: s.id,
        name: s.name,
        phone: s.phone,
        email: s.email,
        plan: p.name,
        amt: p.price,
        date: today(),
        mode,
      };

      setState((prev) => ({
        ...prev,
        students: prev.students.map((q) => (q.id === sid ? { ...q, addons: updatedAddons } : q)),
        pays: [...prev.pays, newPay],
        nid: prev.nid + 1,
      }));
      setModal({ type: 'receipt', payId, withCreds: false });
      showToast(p.name + ' added');
    },
    [state.students, state.plans, state.nid, showToast]
  );

  const adminCheckInOut = useCallback(
    (io, phone, seat) => {
      const ph = phone.trim();
      const s = state.students.find((q) => q.phone === ph);
      if (!s) {
        showToast('No student found with this number');
        return;
      }
      const openIdx = state.att.findIndex((x) => x.sid === s.id && !x.out);
      if (io === 'out') {
        if (openIdx === -1) {
          showToast(s.name + ' is not checked in');
          return;
        }
        setState((prev) => ({
          ...prev,
          att: prev.att.map((x, idx) => (idx === openIdx ? { ...x, out: Date.now() } : x)),
        }));
        showToast(s.name + ' checked out');
      } else {
        if (openIdx !== -1) {
          showToast('Already inside');
          return;
        }
        if (!isActive(s)) {
          showToast('Plan expired. Ask the admin to renew');
          return;
        }
        const planShift = getPlan(state.plans, s.plan)?.shift || 'day';
        const sh = SH[getShiftFromTimeSlot(s.timeSlot, planShift)];
        const h = getHour();
        let f = '';
        if (s.seat && seat !== s.seat) {
          f = 'sitting on ' + seat + ' instead of assigned ' + s.seat;
        } else if (h < sh.s || h >= sh.e) {
          f = 'entered outside ' + sh.n + ' shift';
        }
        setState((prev) => ({
          ...prev,
          att: [...prev.att, { sid: s.id, seat, in: Date.now(), out: null, flag: f }],
        }));
        showToast(s.name + ' checked in' + (f ? ' (flagged)' : ''));
      }
    },
    [state.students, state.att, state.plans, getHour, showToast]
  );

  const updateLibrarySeats = useCallback(
    (totalSeats, seatsPerRow) => {
      const count = Math.max(1, Math.min(250, Number(totalSeats) || 0));
      const perRow = Math.max(1, Math.min(15, Number(seatsPerRow) || 6));
      if (!count || count < 1 || count > 250) {
        showToast('Enter between 1 and 250 seats');
        return false;
      }
      if (activeTenant?.maxSeats && count > activeTenant.maxSeats) {
        showToast(
          `Your plan allows up to ${activeTenant.maxSeats} seats. Contact Main Admin to upgrade.`
        );
        return false;
      }

      const nextSeats = generateSeats(count, perRow);
      const removedOccupied = state.students
        .filter((s) => isActive(s) && !nextSeats.includes(s.seat))
        .map((s) => s.seat);
      const removedLive = state.att
        .filter((x) => !x.out && !nextSeats.includes(x.seat))
        .map((x) => x.seat);
      const blocked = [...new Set([...removedOccupied, ...removedLive])];

      if (blocked.length > 0) {
        showToast(`Cannot remove occupied seat(s): ${blocked.join(', ')}`);
        return false;
      }

      setState((prev) => ({
        ...prev,
        seats: nextSeats,
        seatsPerRow: perRow,
      }));
      setPick(null);
      showToast(`Updated library to ${nextSeats.length} seats & QR codes`);
      return true;
    },
    [state.students, state.att, activeTenant, showToast]
  );

  const regenerateQrSecret = useCallback(() => {
    const nextSecret = rp().toUpperCase();
    setState((prev) => ({
      ...prev,
      qrSecret: nextSecret,
    }));
    showToast(`Generated fresh QR codes for all ${state.seats.length} seats`);
  }, [state.seats.length, showToast]);

  const scanQrCheckInOut = useCallback(
    (rawPayload, preferredAction = 'auto', fallbackSeat = '') => {
      const s = currentStudent;
      if (!s) return { ok: false, message: 'Not signed in as a student' };

      const parsed = parseQrPayload(rawPayload);
      if (!parsed) {
        const msg = 'Invalid QR code or desk code';
        showToast(msg);
        return { ok: false, message: msg };
      }

      if (parsed.tenantId && activeTenant?.id && parsed.tenantId !== activeTenant.id) {
        const msg = 'This QR code belongs to a different library';
        showToast(msg);
        return { ok: false, message: msg };
      }

      let targetSeat = fallbackSeat || s.seat || state.seats[0] || '';
      if (parsed.type === 'seat') {
        if (parsed.secret !== state.qrSecret) {
          const msg = 'Old or invalid seat QR code. Scan the latest QR at the desk';
          showToast(msg);
          return { ok: false, message: msg };
        }
        if (!state.seats.includes(parsed.seat)) {
          const msg = `Seat ${parsed.seat} does not exist in this library`;
          showToast(msg);
          return { ok: false, message: msg };
        }
        targetSeat = parsed.seat;
      } else if (parsed.type === 'desk') {
        if (parsed.code !== W(curW()) && parsed.code !== W(curW() - 1)) {
          const msg = 'Wrong or expired desk code. Scan again';
          showToast(msg);
          return { ok: false, message: msg };
        }
      }

      const openIdx = state.att.findIndex((x) => x.sid === s.id && !x.out);
      const action =
        preferredAction === 'auto' ? (openIdx !== -1 ? 'out' : 'in') : preferredAction;

      if (action === 'out') {
        if (openIdx === -1) {
          const msg = 'You are not checked in';
          showToast(msg);
          return { ok: false, message: msg };
        }
        const now = Date.now();
        const checkedOutSeat = state.att[openIdx].seat;
        setState((prev) => ({
          ...prev,
          att: prev.att.map((x, idx) => (idx === openIdx ? { ...x, out: now } : x)),
        }));
        if (dbHydratedRef.current) {
          sendStudentAction({ type: 'checkout', timestamp: now });
        }
        const msg = `Checked out from seat ${checkedOutSeat}. See you soon!`;
        showToast(msg);
        return { ok: true, action: 'out', seat: checkedOutSeat, timestamp: now, message: msg };
      }

      if (openIdx !== -1) {
        const msg = 'You are already inside';
        showToast(msg);
        return { ok: false, message: msg };
      }
      if (!isActive(s)) {
        const msg = 'Your plan has expired. Please contact the admin';
        showToast(msg);
        return { ok: false, message: msg };
      }
      if (state.att.some((x) => !x.out && x.seat === targetSeat)) {
        const msg = `Seat ${targetSeat} is in use right now`;
        showToast(msg);
        return { ok: false, message: msg };
      }

      const planShift = getPlan(state.plans, s.plan)?.shift || 'day';
      const sh = SH[getShiftFromTimeSlot(s.timeSlot, planShift)];
      const h = getHour();
      let f = '';
      if (s.seat && targetSeat !== s.seat) {
        f = 'sitting on ' + targetSeat + ' instead of assigned ' + s.seat;
      } else if (h < sh.s || h >= sh.e) {
        f = 'entered outside ' + sh.n + ' shift';
      }

      const now = Date.now();
      setState((prev) => ({
        ...prev,
        att: [...prev.att, { sid: s.id, seat: targetSeat, in: now, out: null, flag: f }],
      }));
      if (dbHydratedRef.current) {
        sendStudentAction({ type: 'checkin', seat: targetSeat, flag: f, timestamp: now });
      }
      const msg =
        'Checked in on seat ' + targetSeat + (f ? ' (admin will be notified)' : '');
      showToast(msg);
      return { ok: true, action: 'in', seat: targetSeat, timestamp: now, message: msg };
    },
    [currentStudent, activeTenant, state.qrSecret, state.seats, state.att, state.plans, getHour, showToast]
  );

  const studentCheckInOut = useCallback(
    (io, deskCodeOrQr, seat) => {
      const s = currentStudent;
      if (!s) return { ok: false, message: 'Not signed in' };
      if (io === 'out' && !String(deskCodeOrQr || '').trim()) {
        const openIdx = state.att.findIndex((x) => x.sid === s.id && !x.out);
        if (openIdx === -1) {
          showToast('You are not checked in');
          return { ok: false, message: 'You are not checked in' };
        }
        const now = Date.now();
        const checkedOutSeat = state.att[openIdx].seat;
        setState((prev) => ({
          ...prev,
          att: prev.att.map((x, idx) => (idx === openIdx ? { ...x, out: now } : x)),
        }));
        if (dbHydratedRef.current) {
          sendStudentAction({ type: 'checkout', timestamp: now });
        }
        const msg = 'Checked out. See you soon!';
        showToast(msg);
        return { ok: true, action: 'out', seat: checkedOutSeat, message: msg };
      }
      return scanQrCheckInOut(deskCodeOrQr, io, seat);
    },
    [currentStudent, state.att, scanQrCheckInOut, showToast]
  );

  const bookWalkIn = useCallback(
    ({ name = '', phone = '', planId = null, shift = 'full', fee = 60, mode = 'Cash' }) => {
      const ph = phone.trim();
      if (ph && !/^\d{10}$/.test(ph)) {
        showToast('Enter a valid 10-digit mobile number or leave it blank');
        return false;
      }
      const p = planId ? getPlan(state.plans, planId) : null;
      const effectiveShift =
        shift || (p && p.shift && p.shift !== 'all' ? p.shift : 'full');
      const amt = p ? Number(p.price) || 0 : Math.max(0, Number(fee) || 0);

      const visitorName = name.trim() || 'Walk-in Guest';
      const payId = state.nid;
      const shiftLabel = SH[effectiveShift]?.n || 'Full day';
      const planLabel = p
        ? p.shift === 'all'
          ? `${p.name} (${shiftLabel})`
          : p.name
        : `1-Day Walk-in (${shiftLabel})`;

      const newWalkin = {
        id: Date.now(),
        payId,
        date: today(),
        seat: '',
        shift: effectiveShift,
        planName: planLabel,
        name: visitorName,
        phone: ph,
        amt,
        mode,
        status: 'seated',
        checkIn: Date.now(),
        checkOut: null,
      };

      const newPay = {
        id: payId,
        sid: null,
        name: visitorName,
        phone: ph,
        email: '',
        plan: planLabel,
        amt,
        date: today(),
        mode,
      };

      setState((prev) => ({
        ...prev,
        walkins: [...(prev.walkins || []), newWalkin],
        pays: [...prev.pays, newPay],
        nid: prev.nid + 1,
      }));
      showToast(`1-day entry recorded for ${visitorName} (${planLabel})`);
      return true;
    },
    [state.plans, state.nid, showToast]
  );

  const releaseWalkIn = useCallback(
    (walkinId) => {
      const target = (state.walkins || []).find((w) => w.id === walkinId);
      if (!target || target.status === 'left') return;
      setState((prev) => ({
        ...prev,
        walkins: (prev.walkins || []).map((w) =>
          w.id === walkinId ? { ...w, status: 'left', checkOut: Date.now() } : w
        ),
      }));
      showToast(`${target.name} marked as left`);
    },
    [state.walkins, showToast]
  );

  const addPlan = useCallback(
    ({ name, type, shift, price, days, description, isOneTime }) => {
      const n = name.trim();
      const pr = Number(price);
      const oneTime = type === 'facility' && Boolean(isOneTime);
      const d = oneTime ? 0 : Number(days);
      if (!n || !pr || (!oneTime && !d)) {
        showToast('Fill name, price and duration');
        return false;
      }
      const newPlan = {
        id: state.pid,
        name: n,
        type,
        price: pr,
        days: d,
        shift: type === 'seat' ? shift : '',
        description: type === 'facility' ? String(description || '').trim() : '',
      };
      setState((prev) => ({
        ...prev,
        plans: [...prev.plans, newPlan],
        pid: prev.pid + 1,
      }));
      setModal(null);
      showToast(`${type === 'facility' ? 'Facility' : 'Plan'} "${n}" created`);
      return true;
    },
    [state.pid, showToast]
  );

  const deletePlan = useCallback(
    (planId) => {
      const p = getPlan(state.plans, planId);
      if (!p) return false;

      const activeSeatUsers = state.students.filter(
        (s) => isActive(s) && s.plan == planId
      ).length;
      const activeAddonUsers = state.students.filter((s) =>
        s.addons.some((a) => a.plan == planId && isAddonActive(a))
      ).length;
      const totalActive = activeSeatUsers + activeAddonUsers;

      if (totalActive > 0) {
        showToast(
          `Cannot delete "${p.name}" — ${totalActive} active student(s) are using it`
        );
        return false;
      }

      setState((prev) => ({
        ...prev,
        plans: prev.plans.filter((x) => x.id !== planId),
      }));
      showToast(`Deleted plan "${p.name}"`);
      return true;
    },
    [state.plans, state.students, showToast]
  );

  const addComplaint = useCallback(
    (cat, msg) => {
      const m = msg.trim();
      if (m.length < 5) {
        showToast('Please describe the issue');
        return false;
      }
      const newComp = {
        id: state.cid,
        sid: state.sess.id,
        cat,
        msg: m,
        date: today(),
        status: 'Open',
        reply: '',
      };
      setState((prev) => ({
        ...prev,
        comps: [...prev.comps, newComp],
        cid: prev.cid + 1,
      }));
      if (dbHydratedRef.current && state.sess?.role === 'student') {
        sendStudentAction({ type: 'add_complaint', cat, msg: m });
      }
      showToast('Complaint submitted');
      return true;
    },
    [state.cid, state.sess, showToast]
  );

  const replyComplaint = useCallback(
    (id, replyText, resolve, sender = 'admin') => {
      const r = String(replyText || '').trim();
      if (!r && !resolve) {
        showToast('Type a message to send');
        return false;
      }
      const who = sender === 'student' ? 'student' : 'admin';
      const nowTime = tm(Date.now());
      setState((prev) => ({
        ...prev,
        comps: prev.comps.map((c) => {
          if (c.id !== id) return c;
          const prevReplies =
            c.replies ||
            (c.reply ? [{ sender: 'admin', text: c.reply, time: c.date }] : []);
          const nextReplies = r
            ? [...prevReplies, { sender: who, text: r, time: nowTime }]
            : prevReplies;
          return {
            ...c,
            reply: who === 'admin' && r ? r : c.reply,
            replies: nextReplies,
            status: resolve ? 'Resolved' : c.status,
            resolvedAt: resolve ? c.resolvedAt || Date.now() : c.resolvedAt,
          };
        }),
      }));
      if (dbHydratedRef.current && who === 'student' && state.sess?.role === 'student' && r) {
        sendStudentAction({ type: 'reply_complaint', compId: id, text: r, time: nowTime });
      }
      showToast(resolve ? 'Marked resolved' : 'Message sent');
      return true;
    },
    [state.sess?.role, showToast]
  );

  const addReminderRule = useCallback(
    ({ title, target, timing, days, message }) => {
      const t = String(title || '').trim();
      const msg = String(message || '').trim();
      const d = timing === 'on' ? 0 : Math.max(1, Math.min(60, Number(days) || 0));
      if (!t || !msg) {
        showToast('Enter rule title and message template');
        return false;
      }
      if (timing !== 'on' && !d) {
        showToast('Enter number of days (1–60)');
        return false;
      }
      const nextRule = {
        id: state.rid || Date.now(),
        title: t,
        target: target === 'admin' ? 'admin' : 'student',
        timing: timing === 'before' || timing === 'after' ? timing : 'on',
        days: d,
        enabled: true,
        message: msg,
      };
      setState((prev) => {
        const nextRules = [...(prev.reminderRules || []), nextRule];
        const nextState = {
          ...prev,
          reminderRules: nextRules,
          rid: (prev.rid || nextRules.length) + 1,
        };
        const synced = syncNotificationsForState(nextState);
        return {
          ...nextState,
          notifications: synced.notifications,
        };
      });
      setModal(null);
      showToast('Reminder rule created & synced');
      return true;
    },
    [state.rid, showToast]
  );

  const toggleReminderRule = useCallback((ruleId) => {
    setState((prev) => ({
      ...prev,
      reminderRules: (prev.reminderRules || []).map((r) =>
        r.id === ruleId ? { ...r, enabled: !r.enabled } : r
      ),
    }));
  }, []);

  const deleteReminderRule = useCallback(
    (ruleId) => {
      setState((prev) => ({
        ...prev,
        reminderRules: (prev.reminderRules || []).filter((r) => r.id !== ruleId),
      }));
      showToast('Rule removed');
    },
    [showToast]
  );

  const addEnquiry = useCallback(
    ({ name, phone, interest, note }) => {
      const n = String(name || '').trim();
      const ph = String(phone || '').trim();
      if (!n || !/^\d{10}$/.test(ph)) {
        showToast('Enter visitor name and 10-digit mobile number');
        return false;
      }
      const nextItem = {
        id: state.eid || Date.now(),
        name: n,
        phone: ph,
        interest: String(interest || '').trim() || 'Monthly Membership',
        note: String(note || '').trim(),
        date: today(),
      };
      setState((prev) => ({
        ...prev,
        enquiries: [nextItem, ...(prev.enquiries || [])],
        eid: (prev.eid || 1) + 1,
      }));
      setModal(null);
      showToast('Follow up added');
      return true;
    },
    [state.eid, showToast]
  );

  const deleteEnquiry = useCallback(
    (enqId) => {
      setState((prev) => ({
        ...prev,
        enquiries: (prev.enquiries || []).filter((e) => e.id !== enqId),
      }));
      showToast('Follow up removed');
    },
    [showToast]
  );

  const deleteStudent = useCallback(
    (studentId) => {
      const target = state.students.find((s) => s.id === studentId);
      if (!target) return;
      setState((prev) => ({
        ...prev,
        students: prev.students.filter((s) => s.id !== studentId),
        att: prev.att.filter((x) => x.sid !== studentId),
        pays: prev.pays.filter((p) => p.sid !== studentId),
        comps: prev.comps.filter((c) => c.sid !== studentId),
        notifications: (prev.notifications || []).filter(
          (n) => n.sid !== studentId
        ),
      }));
      if (profileStudentId === studentId) {
        setProfileStudentId(null);
        setViewState('stu');
      }
      showToast(`Deleted ${target.name} and all their records`);
    },
    [state.students, profileStudentId, showToast]
  );

  const updateStudentPassword = useCallback(
    async (studentId, newPassword, currentPassword = null) => {
      const cleanPw = String(newPassword || '').trim();
      if (cleanPw.length < 4) {
        showToast('Password must be at least 4 characters');
        return false;
      }
      const target = state.students.find((s) => s.id === studentId);
      if (!target) {
        showToast('Student not found');
        return false;
      }
      if (state.sess?.role === 'student' && dbHydratedRef.current) {
        const res = await sendStudentAction({
          type: 'change_password',
          currentPassword: String(currentPassword || ''),
          newPassword: cleanPw,
        });
        if (!res.ok) {
          showToast(res.error || 'Current password is incorrect');
          return false;
        }
        showToast('Password updated successfully');
        return true;
      }
      setState((prev) => ({
        ...prev,
        students: prev.students.map((s) =>
          s.id === studentId ? { ...s, pw: cleanPw } : s
        ),
      }));
      showToast(`Password updated for ${target.name}`);
      return true;
    },
    [state.students, state.sess?.role, showToast]
  );

  const markNotificationRead = useCallback(
    (notifId) => {
      setState((prev) => ({
        ...prev,
        notifications: (prev.notifications || []).map((n) =>
          n.id === notifId ? { ...n, read: true } : n
        ),
      }));
      if (state.sess?.role === 'student' && dbHydratedRef.current) {
        sendStudentAction({ type: 'mark_notif_read', notifId });
      }
    },
    [state.sess?.role]
  );

  const markAllNotificationsRead = useCallback(
    (role, studentId = null) => {
      setState((prev) => ({
        ...prev,
        notifications: (prev.notifications || []).map((n) => {
          const matches =
            role === 'admin'
              ? n.recipientRole === 'admin'
              : n.recipientRole === 'student' && n.sid === studentId;
          return matches ? { ...n, read: true } : n;
        }),
      }));
      if (role === 'student' && state.sess?.role === 'student' && dbHydratedRef.current) {
        sendStudentAction({ type: 'mark_all_notifs_read' });
      }
    },
    [state.sess?.role]
  );

  const clearReadNotifications = useCallback(
    (role, studentId = null) => {
      setState((prev) => ({
        ...prev,
        notifications: (prev.notifications || []).filter((n) => {
          const matches =
            role === 'admin'
              ? n.recipientRole === 'admin'
              : n.recipientRole === 'student' && n.sid === studentId;
          return !(matches && n.read);
        }),
      }));
      if (role === 'student' && state.sess?.role === 'student' && dbHydratedRef.current) {
        sendStudentAction({ type: 'clear_read_notifs' });
      }
    },
    [state.sess?.role]
  );

  const getAlerts = useCallback(() => {
    const a = [];
    const oc = state.comps.filter((c) => c.status === 'Open').length;
    state.students.forEach((s) => {
      const d = diffDays(s.end);
      if (d === 0) a.push(['rd', s.name + '’s plan expires today']);
      else if (d > 0 && d <= 3) a.push(['am', s.name + '’s plan expires in ' + d + ' day(s)']);
      else if (d < 0 && d >= -3) a.push(['rd', s.name + '’s plan expired ' + -d + ' day(s) ago']);

      (s.addons || []).forEach((ad) => {
        if (ad.oneTime || !ad.end) return;
        const adDiff = diffDays(ad.end);
        const adName = getPlan(state.plans, ad.plan)?.name || 'Facility';
        if (adDiff === 0) a.push(['rd', `${s.name}’s ${adName} expires today`]);
        else if (adDiff > 0 && adDiff <= 3)
          a.push(['am', `${s.name}’s ${adName} expires in ${adDiff} day(s)`]);
        else if (adDiff < 0 && adDiff >= -3)
          a.push(['rd', `${s.name}’s ${adName} expired ${-adDiff} day(s) ago`]);
      });
    });
    const h = getHour();
    state.att
      .filter((x) => !x.out)
      .forEach((x) => {
        const s = state.students.find((q) => q.id === x.sid);
        if (!s) return;
        const planShift = getPlan(state.plans, s.plan)?.shift || 'day';
        const sh = SH[getShiftFromTimeSlot(s.timeSlot, planShift)];
        if (h >= sh.e) {
          a.push(['rd', `${s.name} is still inside after the ${sh.n} shift ended (${sh.e}:00)`]);
        }
        if (x.flag) a.push(['am', `${s.name}: ${x.flag}`]);
      });
    if (oc) a.push(['am', `${oc} open complaint(s) need a reply`]);
    return a;
  }, [state.comps, state.students, state.att, state.plans, getHour]);

  const value = {
    state,
    view,
    setView,
    hourOverride,
    setHourOverride,
    getHour,
    pick,
    setPick,
    seatShift,
    setSeatShift,
    loginRole,
    setLoginRole,
    histMonth,
    setHistMonth,
    generatedPw,
    setGeneratedPw,
    modal,
    profileStudentId,
    closeModal,
    toastMsg,
    showToast,
    tick,
    theme,
    toggleTheme,
    pendingQr,
    setPendingQr,
    clearPendingQr,
    qrResultPopup,
    setQrResultPopup,
    currentStudent,
    login,
    demoLogin,
    logout,
    resetData,
    openReceipt,
    openLoginInfo,
    openRegisterModal,
    openAddonModal,
    openPlanModal,
    openSeatLayoutModal,
    openRuleModal,
    openEnquiryModal,
    openProfileModal,
    addStudent,
    resendWelcomeEmail,
    welcomeEmailStatus,
    renewStudent,
    giveAddon,
    adminCheckInOut,
    studentCheckInOut,
    scanQrCheckInOut,
    updateLibrarySeats,
    regenerateQrSecret,
    bookWalkIn,
    releaseWalkIn,
    addPlan,
    deletePlan,
    addComplaint,
    replyComplaint,
    addReminderRule,
    toggleReminderRule,
    deleteReminderRule,
    addEnquiry,
    deleteEnquiry,
    deleteStudent,
    updateStudentPassword,
    refreshFromDb,
    markNotificationRead,
    markAllNotificationsRead,
    clearReadNotifications,
    getAlerts,
    // Multi-tenant SaaS API
    saasRegistry,
    activeTenant,
    saasModal,
    saasVersion,
    openSaasModal,
    closeSaasModal,
    impersonateTenant,
    exitImpersonation,
    createTenant,
    resendTenantWelcomeEmail,
    tenantEmailStatus,
    updateTenant,
    renewTenant,
    toggleTenantStatus,
    deleteTenant,
    addSaasPlan,
    updateSaasPlan,
    deleteSaasPlan,
    addSaasPayment,
    deleteSaasPayment,
    updatePlatformSettings,
  };

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
}

export function useLibrary() {
  const ctx = useContext(LibraryContext);
  if (!ctx) throw new Error('useLibrary must be used within LibraryProvider');
  return ctx;
}

