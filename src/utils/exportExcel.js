import * as XLSX from 'xlsx';

function groupPayments(pays, key) {
  const map = {};
  pays.forEach((p) => {
    const k = p[key] || 'Other';
    if (!map[k]) map[k] = { count: 0, amount: 0 };
    map[k].count += 1;
    map[k].amount += p.amt;
  });
  return Object.entries(map).map(([name, info]) => ({
    name,
    count: info.count,
    amount: info.amount,
  }));
}

export function exportMonthlyRevenueExcel({
  monthLabel,
  monthPays,
  allPays,
  students,
  plans,
  monthsList,
}) {
  const wb = XLSX.utils.book_new();

  const totalAmt = monthPays.reduce((s, p) => s + p.amt, 0);
  const avgAmt = monthPays.length ? Math.round(totalAmt / monthPays.length) : 0;
  const byPlan = groupPayments(monthPays, 'plan');
  const byMode = groupPayments(monthPays, 'mode');

  // Sheet 1: Summary
  const summaryRows = [
    ['Library ERP - Monthly Revenue Report'],
    ['Period', monthLabel],
    ['Generated On', new Date().toLocaleString('en-IN')],
    [],
    ['Metric', 'Value'],
    ['Total Revenue (INR)', totalAmt],
    ['Total Transactions', monthPays.length],
    ['Average Payment (INR)', avgAmt],
    [],
    ['Breakdown by Plan', 'Transactions', 'Amount (INR)', 'Share (%)'],
    ...byPlan.map((r) => [
      r.name,
      r.count,
      r.amount,
      totalAmt ? Number(((r.amount / totalAmt) * 100).toFixed(1)) : 0,
    ]),
    [],
    ['Breakdown by Payment Mode', 'Transactions', 'Amount (INR)', 'Share (%)'],
    ...byMode.map((r) => [
      r.name,
      r.count,
      r.amount,
      totalAmt ? Number(((r.amount / totalAmt) * 100).toFixed(1)) : 0,
    ]),
  ];

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 28 }, { wch: 18 }, { wch: 16 }, { wch: 12 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');

  // Sheet 2: Transactions
  const sortedMonthPays = monthPays
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);

  const txRows = sortedMonthPays.map((p) => {
    const stu = students.find((s) => s.id === p.sid);
    return {
      'Receipt #': p.id,
      Date: p.date,
      'Student ID': stu?.uid || '-',
      'Student Name': p.name,
      Phone: p.phone || '-',
      Email: p.email || '-',
      Plan: p.plan,
      'Time Slot': stu?.timeSlot || '-',
      'Amount (INR)': p.amt,
      'Payment Mode': p.mode,
    };
  });

  const wsTx = XLSX.utils.json_to_sheet(
    txRows.length > 0
      ? txRows
      : [{ Info: `No payments recorded for ${monthLabel}` }]
  );
  wsTx['!cols'] = [
    { wch: 11 },
    { wch: 13 },
    { wch: 12 },
    { wch: 22 },
    { wch: 14 },
    { wch: 24 },
    { wch: 22 },
    { wch: 28 },
    { wch: 14 },
    { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(wb, wsTx, 'Payments');

  // Sheet 3: Monthly Comparison (Last 6 months + all available months)
  const monthKeys = [...new Set([...monthsList, ...allPays.map((p) => p.date.slice(0, 7))])]
    .sort();
  const compRows = monthKeys.map((m) => {
    const list = allPays.filter((p) => p.date.startsWith(m));
    const rev = list.reduce((s, p) => s + p.amt, 0);
    const upi = list.filter((p) => p.mode === 'UPI').reduce((s, p) => s + p.amt, 0);
    const cash = list.filter((p) => p.mode === 'Cash').reduce((s, p) => s + p.amt, 0);
    return {
      Month: m,
      Transactions: list.length,
      'UPI (INR)': upi,
      'Cash (INR)': cash,
      'Total Revenue (INR)': rev,
    };
  });
  const wsComp = XLSX.utils.json_to_sheet(compRows);
  wsComp['!cols'] = [
    { wch: 12 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 20 },
  ];
  XLSX.utils.book_append_sheet(wb, wsComp, 'Monthly Trend');

  // Sheet 4: Active Plans Reference
  if (plans?.length) {
    const planRows = plans.map((p) => ({
      'Plan Name': p.name,
      Type: p.type,
      'Duration (Days)': p.days || 'One-time',
      'Price (INR)': p.price,
    }));
    const wsPlans = XLSX.utils.json_to_sheet(planRows);
    wsPlans['!cols'] = [{ wch: 24 }, { wch: 12 }, { wch: 16 }, { wch: 14 }];
    XLSX.utils.book_append_sheet(wb, wsPlans, 'Plans');
  }

  const safeSlug = String(monthLabel).replace(/[^a-zA-Z0-9_-]+/g, '-');
  XLSX.writeFile(wb, `Library-Revenue-${safeSlug}.xlsx`);
}

// =========================================================
// FULL MULTI-SHEET LIBRARY BACKUP (Monthly / Yearly / Range)
// =========================================================

function dateInRange(dateStr, fromDate, toDate) {
  const d = String(dateStr || '').slice(0, 10);
  if (!d) return false;
  if (fromDate && d < fromDate) return false;
  if (toDate && d > toDate) return false;
  return true;
}

function fmtTime(ts) {
  if (!ts) return '-';
  try {
    return new Date(ts).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return '-';
  }
}

function fmtDateIso(ts) {
  if (!ts) return '';
  try {
    return new Date(ts).toISOString().slice(0, 10);
  } catch {
    return '';
  }
}

function fmtDuration(inTs, outTs) {
  if (!inTs || !outTs) return outTs ? '-' : 'Inside';
  const mins = Math.max(0, Math.round((outTs - inTs) / 60000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function autoFitCols(rows, fallback = [22, 18, 16]) {
  if (!rows || rows.length === 0) return fallback.map((wch) => ({ wch }));
  const keys = Object.keys(rows[0]);
  return keys.map((key) => {
    const maxLen = Math.max(
      key.length,
      ...rows.slice(0, 200).map((r) => String(r[key] ?? '').length)
    );
    return { wch: Math.min(44, Math.max(11, maxLen + 3)) };
  });
}

function getBackupDateBounds({ mode, month, year, fromDate, toDate }) {
  if (mode === 'monthly') {
    const safeMonth = month || new Date().toISOString().slice(0, 7);
    const [y, m] = safeMonth.split('-').map(Number);
    const lastDay = new Date(y, m, 0).getDate();
    return {
      from: `${safeMonth}-01`,
      to: `${safeMonth}-${String(lastDay).padStart(2, '0')}`,
      label: `Monthly (${safeMonth})`,
      slug: `Monthly-${safeMonth}`,
    };
  }
  if (mode === 'yearly') {
    const safeYear = String(year || new Date().getFullYear());
    return {
      from: `${safeYear}-01-01`,
      to: `${safeYear}-12-31`,
      label: `Yearly (${safeYear})`,
      slug: `Yearly-${safeYear}`,
    };
  }
  const f = fromDate || '';
  const t = toDate || '';
  return {
    from: f,
    to: t,
    label: f && t ? `Range (${f} to ${t})` : 'Custom Range',
    slug: f && t ? `${f}-to-${t}` : 'Custom-Range',
  };
}

export function computeBackupSnapshot(state, options = {}) {
  const {
    mode = 'monthly',
    month,
    year,
    fromDate,
    toDate,
    includeAllStudents = true,
  } = options;

  const bounds = getBackupDateBounds({ mode, month, year, fromDate, toDate });
  const { from, to } = bounds;

  const allStudents = Array.isArray(state.students) ? state.students : [];
  const students = includeAllStudents
    ? allStudents
    : allStudents.filter(
        (s) =>
          dateInRange(s.start, from, to) ||
          dateInRange(s.end, from, to) ||
          (s.start <= to && s.end >= from)
      );

  const payments = (Array.isArray(state.pays) ? state.pays : [])
    .filter((p) => dateInRange(p.date, from, to))
    .slice()
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || b.id - a.id);

  const attendance = (Array.isArray(state.att) ? state.att : [])
    .filter((a) => dateInRange(fmtDateIso(a.in), from, to))
    .slice()
    .sort((a, b) => (b.in || 0) - (a.in || 0));

  const walkins = (Array.isArray(state.walkins) ? state.walkins : [])
    .filter((w) => dateInRange(w.date, from, to))
    .slice()
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

  const enquiries = (Array.isArray(state.enquiries) ? state.enquiries : [])
    .filter((e) => dateInRange(e.date, from, to))
    .slice()
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

  const complaints = (Array.isArray(state.comps) ? state.comps : [])
    .filter((c) => dateInRange(c.date, from, to))
    .slice()
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

  const seats = Array.isArray(state.seats) ? state.seats : [];
  const plans = Array.isArray(state.plans) ? state.plans : [];

  const totalRevenue = payments.reduce((sum, p) => sum + (Number(p.amt) || 0), 0);
  const upiRevenue = payments
    .filter((p) => String(p.mode || '').toLowerCase() === 'upi')
    .reduce((sum, p) => sum + (Number(p.amt) || 0), 0);
  const cashRevenue = payments
    .filter((p) => String(p.mode || '').toLowerCase() === 'cash')
    .reduce((sum, p) => sum + (Number(p.amt) || 0), 0);

  return {
    bounds,
    students,
    payments,
    attendance,
    walkins,
    enquiries,
    complaints,
    seats,
    plans,
    totalRevenue,
    upiRevenue,
    cashRevenue,
  };
}

export function makeBackupFileName(tenant, bounds) {
  const libSlug =
    String(tenant?.name || 'Library')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'Library';
  return `${libSlug}-Backup-${bounds.slug}.xlsx`;
}

export function exportLibraryBackupExcel(state, tenant, options = {}) {
  const snapshot = computeBackupSnapshot(state, options);
  const { bounds } = snapshot;
  const wb = XLSX.utils.book_new();
  const libName = tenant?.name || 'Library ERP';
  const ownerName = tenant?.ownerName || '-';
  const todayStr = new Date().toISOString().slice(0, 10);

  const studentById = new Map((state.students || []).map((s) => [s.id, s]));
  const planById = new Map((state.plans || []).map((p) => [p.id, p]));

  // Sheet 1: Summary
  const activeStudentsCount = (state.students || []).filter(
    (s) => s.end && s.end >= todayStr
  ).length;
  const summaryRows = [
    [`${libName} — Complete Panel Excel Backup`],
    ['Owner Name', ownerName],
    ['City', tenant?.city || '-'],
    ['Phone', tenant?.phone || '-'],
    ['Backup Period', bounds.label],
    ['Date Range', `${bounds.from || 'Start'} to ${bounds.to || 'Today'}`],
    ['Generated On', new Date().toLocaleString('en-IN')],
    [],
    ['Summary Metric', 'Value'],
    ['Total Revenue in Period (INR)', snapshot.totalRevenue],
    ['UPI Revenue (INR)', snapshot.upiRevenue],
    ['Cash Revenue (INR)', snapshot.cashRevenue],
    ['Payment Transactions', snapshot.payments.length],
    ['Students Included in Backup', snapshot.students.length],
    ['Active Students (Today)', activeStudentsCount],
    ['Attendance Logs in Period', snapshot.attendance.length],
    ['1-Day Passes in Period', snapshot.walkins.length],
    ['Plans & Facilities', snapshot.plans.length],
    ['Follow Ups in Period', snapshot.enquiries.length],
    ['Complaints in Period', snapshot.complaints.length],
    [],
    ['Included Excel Sheets', 'Rows Exported'],
    ['Students', snapshot.students.length],
    ['Payments', snapshot.payments.length],
    ['Attendance', snapshot.attendance.length],
    ['1-Day Passes', snapshot.walkins.length],
    ['Plans & Facilities', snapshot.plans.length],
    ['Follow Up', snapshot.enquiries.length],
    ['Complaints', snapshot.complaints.length],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 32 }, { wch: 28 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');

  // Sheet 2: Students
  const stuRows = snapshot.students.map((s) => {
    const planObj = planById.get(s.plan);
    const active = s.end && s.end >= todayStr;
    const addonsText = (s.addons || [])
      .map((a) => {
        const ap = planById.get(a.plan);
        return `${ap?.name || 'Add-on'}${a.unit ? ` #${a.unit}` : ''} (till ${a.end || '-'})`;
      })
      .join('; ');
    return {
      'Student ID': s.uid || '-',
      Name: s.name || '-',
      Mobile: s.phone || '-',
      Email: s.email || '-',
      Address: s.addr || '-',
      'ID Proof': s.idProof || '-',
      Plan: planObj?.name || '-',
      'Time Slot': s.timeSlot || '-',
      Seat: s.seat || 'Unassigned',
      'Start Date': s.start || '-',
      'End Date': s.end || '-',
      Status: active ? 'Active' : 'Expired',
      'Extra Facilities': addonsText || '-',
    };
  });
  const wsStu = XLSX.utils.json_to_sheet(
    stuRows.length ? stuRows : [{ Info: `No students found for ${bounds.label}` }]
  );
  wsStu['!cols'] = autoFitCols(stuRows, [32]);
  XLSX.utils.book_append_sheet(wb, wsStu, 'Students');

  // Sheet 3: Payments
  const payRows = snapshot.payments.map((p) => {
    const stu = studentById.get(p.sid);
    return {
      'Receipt #': p.id,
      Date: p.date || '-',
      'Student ID': stu?.uid || (p.sid ? `ID-${p.sid}` : '1-Day Pass'),
      'Student / Visitor': p.name || '-',
      Mobile: p.phone || '-',
      Email: p.email || '-',
      'Plan / Item': p.plan || '-',
      'Amount (INR)': Number(p.amt) || 0,
      'Payment Mode': p.mode || '-',
    };
  });
  const wsPay = XLSX.utils.json_to_sheet(
    payRows.length ? payRows : [{ Info: `No payments recorded for ${bounds.label}` }]
  );
  wsPay['!cols'] = autoFitCols(payRows, [34]);
  XLSX.utils.book_append_sheet(wb, wsPay, 'Payments');

  // Sheet 4: Attendance
  const attRows = snapshot.attendance.map((a) => {
    const stu = studentById.get(a.sid);
    return {
      Date: fmtDateIso(a.in) || '-',
      'Student ID': stu?.uid || '-',
      'Student Name': stu?.name || '-',
      Seat: a.seat || '-',
      'Entry Time': fmtTime(a.in),
      'Exit Time': a.out ? fmtTime(a.out) : 'Still Inside',
      Duration: fmtDuration(a.in, a.out),
      Flag: a.flag || '-',
    };
  });
  const wsAtt = XLSX.utils.json_to_sheet(
    attRows.length ? attRows : [{ Info: `No attendance logs for ${bounds.label}` }]
  );
  wsAtt['!cols'] = autoFitCols(attRows, [34]);
  XLSX.utils.book_append_sheet(wb, wsAtt, 'Attendance');

  // Sheet 5: 1-Day Passes
  const walkRows = snapshot.walkins.map((w) => ({
    Date: w.date || '-',
    'Receipt #': w.payId || '-',
    Visitor: w.name || '-',
    Mobile: w.phone || '-',
    Plan: w.planName || '1-Day Pass',
    Shift: w.shift || 'full',
    Seat: w.seat || '-',
    'Amount (INR)': Number(w.amt) || 0,
    Mode: w.mode || '-',
    'Check-In': fmtTime(w.checkIn),
    'Check-Out': w.checkOut ? fmtTime(w.checkOut) : 'Seated',
    Status: w.status || '-',
  }));
  const wsWalk = XLSX.utils.json_to_sheet(
    walkRows.length ? walkRows : [{ Info: `No 1-day passes recorded for ${bounds.label}` }]
  );
  wsWalk['!cols'] = autoFitCols(walkRows, [34]);
  XLSX.utils.book_append_sheet(wb, wsWalk, '1-Day Passes');

  // Sheet 6: Plans & Facilities
  const planRows = snapshot.plans.map((p) => ({
    'Plan ID': p.id,
    'Plan Name': p.name,
    Type: p.type === 'facility' ? 'Facility Add-on' : 'Seat Plan',
    Shift: p.shift || '-',
    'Duration (Days)': p.days ? p.days : 'One-time',
    'Price (INR)': Number(p.price) || 0,
    'Max Units': p.trackUnits ? p.maxUnits || 0 : '-',
    'Active Subscribers': (state.students || []).filter(
      (s) => s.end && s.end >= todayStr && s.plan === p.id
    ).length,
  }));
  const wsPlans = XLSX.utils.json_to_sheet(
    planRows.length ? planRows : [{ Info: 'No plans configured' }]
  );
  wsPlans['!cols'] = autoFitCols(planRows, [24]);
  XLSX.utils.book_append_sheet(wb, wsPlans, 'Plans & Facilities');

  // Sheet 7: Follow Up
  const enqRows = snapshot.enquiries.map((e) => ({
    Date: e.date || '-',
    Name: e.name || '-',
    Mobile: e.phone || '-',
    Interest: e.interest || '-',
    Note: e.note || '-',
  }));
  const wsEnq = XLSX.utils.json_to_sheet(
    enqRows.length ? enqRows : [{ Info: `No follow ups recorded for ${bounds.label}` }]
  );
  wsEnq['!cols'] = autoFitCols(enqRows, [34]);
  XLSX.utils.book_append_sheet(wb, wsEnq, 'Follow Up');

  // Sheet 8: Complaints
  const compRows = snapshot.complaints.map((c) => {
    const stu = studentById.get(c.sid);
    return {
      Date: c.date || '-',
      'Student ID': stu?.uid || '-',
      'Student Name': stu?.name || '-',
      Category: c.cat || '-',
      Message: c.msg || '-',
      Status: c.status || '-',
      'Admin Reply': c.reply || '-',
    };
  });
  const wsComp = XLSX.utils.json_to_sheet(
    compRows.length ? compRows : [{ Info: `No complaints recorded for ${bounds.label}` }]
  );
  wsComp['!cols'] = autoFitCols(compRows, [34]);
  XLSX.utils.book_append_sheet(wb, wsComp, 'Complaints');

  const fileName = makeBackupFileName(tenant, bounds);
  XLSX.writeFile(wb, fileName);
  return { fileName, snapshot };
}
