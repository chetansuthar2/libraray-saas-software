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
