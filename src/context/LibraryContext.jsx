import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import {
  AT,
  ST,
  SH,
  today,
  addDays,
  diffDays,
  rp,
  uid,
  createSeedData,
  loadState,
  saveState,
  getPlan,
  isActive,
  isAddonActive,
  tm,
  W,
  curW,
  generateSeats,
  parseQrPayload,
  getOccupant,
  defaultTimeSlotForShift,
  getShiftFromTimeSlot,
  normalizeComplaints,
  syncNotificationsForState,
  RESOLVED_RETENTION_MS,
} from '../utils/library';
import { buildFormattedLoginText } from '../utils/receiptPdf';

const LibraryContext = createContext(null);

export function LibraryProvider({ children }) {
  const [state, setState] = useState(() => loadState());
  const [view, setViewState] = useState('dash');
  const [hourOverride, setHourOverride] = useState(null);
  const [pick, setPick] = useState(null);
  const [seatShift, setSeatShift] = useState('day');
  const [loginRole, setLoginRole] = useState('student');
  const [histMonth, setHistMonth] = useState(() => today().slice(0, 7));
  const [generatedPw, setGeneratedPw] = useState(() => rp());
  const [modal, setModal] = useState(null);
  const [profileStudentId, setProfileStudentId] = useState(null);
  const [toastMsg, setToastMsg] = useState('');
  const [tick, setTick] = useState(0);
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

  useEffect(() => {
    saveState(state);
  }, [state]);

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

  // Keep current view valid for current session role
  useEffect(() => {
    if (!state.sess) return;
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

  const closeModal = useCallback(() => setModal(null), []);

  const setView = useCallback((nextView) => {
    setViewState(nextView);
    setPick(null);
    window.scrollTo(0, 0);
  }, []);

  const getHour = useCallback(() => {
    return hourOverride ?? new Date().getHours();
  }, [hourOverride]);

  const currentStudent = state.sess?.role === 'student'
    ? state.students.find((s) => s.id === state.sess.id) || null
    : null;

  const login = useCallback(
    (username, password, roleOverride) => {
      const role = roleOverride || loginRole;
      const u = username.trim();
      const w = password;
      if (role === 'admin') {
        if (u.toLowerCase() !== 'admin' || w !== state.adminPw) {
          showToast('Wrong username or password');
          return false;
        }
        setState((prev) => ({ ...prev, sess: { role: 'admin' } }));
        setViewState('dash');
        setPick(null);
        return true;
      } else {
        const s = state.students.find(
          (x) => x.uid.toLowerCase() === u.toLowerCase() || x.phone === u
        );
        if (!s || s.pw !== w) {
          showToast('Wrong ID or password');
          return false;
        }
        const plan = getPlan(state.plans, s.plan);
        setState((prev) => ({ ...prev, sess: { role: 'student', id: s.id } }));
        setViewState('home');
        if (plan?.shift) setSeatShift(plan.shift);
        setPick(null);
        return true;
      }
    },
    [loginRole, state.adminPw, state.students, state.plans, showToast]
  );

  const demoLogin = useCallback(
    (role) => {
      setLoginRole(role);
      const u = role === 'admin' ? 'admin' : 'LIB1002';
      const w = role === 'admin' ? 'admin123' : 'pass123';
      login(u, w, role);
    },
    [login]
  );

  const logout = useCallback(() => {
    setState((prev) => ({ ...prev, sess: null }));
    setModal(null);
    setPick(null);
  }, []);

  const resetData = useCallback(() => {
    const seeded = createSeedData();
    setState(seeded);
    setPick(null);
    setModal(null);
    showToast('Demo data restored');
  }, [showToast]);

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
        window.location.origin
      );
      window.open(
        `https://wa.me/91${stu.phone}?text=${encodeURIComponent(text)}`,
        '_blank',
        'noopener,noreferrer'
      );
    },
    [state.students, state.plans, showToast]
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
      const p = getPlan(state.plans, planId);
      const st = startDate || today();
      const newId = state.sid;
      const payId = state.nid;
      const newStudent = {
        id: newId,
        uid: uid(newId),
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
      setModal({ type: 'receipt', payId, withCreds: true });
    },
    [state.students, state.plans, state.sid, state.nid, showToast]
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
    [state.students, state.att, showToast]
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
        const checkedOutSeat = state.att[openIdx].seat;
        setState((prev) => ({
          ...prev,
          att: prev.att.map((x, idx) => (idx === openIdx ? { ...x, out: Date.now() } : x)),
        }));
        const msg = `Checked out from seat ${checkedOutSeat}. See you soon!`;
        showToast(msg);
        return { ok: true, action: 'out', seat: checkedOutSeat, message: msg };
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

      setState((prev) => ({
        ...prev,
        att: [...prev.att, { sid: s.id, seat: targetSeat, in: Date.now(), out: null, flag: f }],
      }));
      const msg =
        'Checked in on seat ' + targetSeat + (f ? ' (admin will be notified)' : '');
      showToast(msg);
      return { ok: true, action: 'in', seat: targetSeat, message: msg };
    },
    [currentStudent, state.qrSecret, state.seats, state.att, state.plans, getHour, showToast]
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
        const checkedOutSeat = state.att[openIdx].seat;
        setState((prev) => ({
          ...prev,
          att: prev.att.map((x, idx) => (idx === openIdx ? { ...x, out: Date.now() } : x)),
        }));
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
      showToast('Complaint submitted');
      return true;
    },
    [state.cid, state.sess, showToast]
  );

  const replyComplaint = useCallback(
    (id, replyText, resolve) => {
      const r = String(replyText || '').trim();
      if (!r && !resolve) {
        showToast('Type a message to send');
        return false;
      }
      setState((prev) => ({
        ...prev,
        comps: prev.comps.map((c) => {
          if (c.id !== id) return c;
          const prevReplies =
            c.replies ||
            (c.reply ? [{ sender: 'admin', text: c.reply, time: c.date }] : []);
          const nextReplies = r
            ? [...prevReplies, { sender: 'admin', text: r, time: tm(Date.now()) }]
            : prevReplies;
          return {
            ...c,
            reply: r ? r : c.reply,
            replies: nextReplies,
            status: resolve ? 'Resolved' : c.status,
            resolvedAt: resolve ? c.resolvedAt || Date.now() : c.resolvedAt,
          };
        }),
      }));
      showToast(resolve ? 'Marked resolved' : 'Message sent');
      return true;
    },
    [showToast]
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
      showToast('Enquiry added');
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
      showToast('Enquiry removed');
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

  const markNotificationRead = useCallback((notifId) => {
    setState((prev) => ({
      ...prev,
      notifications: (prev.notifications || []).map((n) =>
        n.id === notifId ? { ...n, read: true } : n
      ),
    }));
  }, []);

  const markAllNotificationsRead = useCallback((role, studentId = null) => {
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
  }, []);

  const clearReadNotifications = useCallback((role, studentId = null) => {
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
  }, []);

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
    markNotificationRead,
    markAllNotificationsRead,
    clearReadNotifications,
    getAlerts,
  };

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
}

export function useLibrary() {
  const ctx = useContext(LibraryContext);
  if (!ctx) throw new Error('useLibrary must be used within LibraryProvider');
  return ctx;
}

