import { jsPDF } from 'jspdf';

function toCleanAscii(str) {
  return String(str ?? '')
    .replace(/[–—]/g, '-')
    .replace(/·/g, '-')
    .replace(/₹/g, 'Rs. ')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatDecimalInr(n) {
  return Number(n || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatTotalInr(n) {
  const num = Number(n || 0);
  if (Number.isInteger(num)) return num.toLocaleString('en-IN');
  return formatDecimalInr(num);
}

function numberToIndianWords(num) {
  const amount = Math.round(Number(num) || 0);
  if (amount <= 0) return 'Rupees Zero Only';

  const ones = [
    '',
    'One',
    'Two',
    'Three',
    'Four',
    'Five',
    'Six',
    'Seven',
    'Eight',
    'Nine',
    'Ten',
    'Eleven',
    'Twelve',
    'Thirteen',
    'Fourteen',
    'Fifteen',
    'Sixteen',
    'Seventeen',
    'Eighteen',
    'Nineteen',
  ];
  const tens = [
    '',
    '',
    'Twenty',
    'Thirty',
    'Forty',
    'Fifty',
    'Sixty',
    'Seventy',
    'Eighty',
    'Ninety',
  ];

  const twoDigits = (n) => {
    if (n < 20) return ones[n];
    return `${tens[Math.floor(n / 10)]}${n % 10 ? ' ' + ones[n % 10] : ''}`;
  };

  const threeDigits = (n) => {
    if (n < 100) return twoDigits(n);
    const h = Math.floor(n / 100);
    const rem = n % 100;
    return `${ones[h]} Hundred${rem ? ' ' + twoDigits(rem) : ''}`;
  };

  let n = amount;
  const parts = [];

  const crore = Math.floor(n / 10000000);
  if (crore) {
    parts.push(`${threeDigits(crore)} Crore`);
    n %= 10000000;
  }

  const lakh = Math.floor(n / 100000);
  if (lakh) {
    parts.push(`${twoDigits(lakh)} Lakh`);
    n %= 100000;
  }

  const thousand = Math.floor(n / 1000);
  if (thousand) {
    parts.push(`${twoDigits(thousand)} Thousand`);
    n %= 1000;
  }

  if (n > 0) {
    parts.push(threeDigits(n));
  }

  return `Rupees ${parts.join(' ').trim()} Only`;
}

export function buildFormattedLoginText(student, planName, portalUrl, tenant = null) {
  const libName = toCleanAscii(tenant?.name || 'Library ERP');
  const ownerName = toCleanAscii(tenant?.ownerName || '');
  const lines = [
    `Hello ${student.name},`,
    ``,
    `Welcome to ${libName}! Your student portal account is ready.`,
    ``,
    `----------------------------------------`,
    `STUDENT LOGIN CREDENTIALS`,
    `----------------------------------------`,
    `Portal Link : ${portalUrl}`,
    `Student ID  : ${student.uid}`,
    `Mobile No.  : ${student.phone}`,
    `Password    : ${
      student.pw && !String(student.pw).startsWith('scrypt$')
        ? student.pw
        : '(Use your set password or Forgot Password to reset)'
    }`,
    `----------------------------------------`,
    ``,
    `MEMBERSHIP SUMMARY`,
    `Plan        : ${planName || '-'}`,
    `Time Slot   : ${student.timeSlot || 'Full Day (06:00 – 23:00)'}`,
    `Valid From  : ${student.start}`,
    `Valid Till  : ${student.end}`,
    ``,
    `How to check in:`,
    `Sign in to your student portal and scan any free seat QR code at the library to mark your Entry & Exit.`,
    ``,
    `Regards,`,
    ownerName ? `${ownerName} (${libName})` : libName,
  ];
  return lines.join('\n');
}

export function buildFormattedReceiptEmail(pay, student, tenant = null) {
  const libName = toCleanAscii(tenant?.name || 'Library ERP');
  const ownerName = toCleanAscii(tenant?.ownerName || '');
  const lines = [
    `Hello ${pay.name},`,
    ``,
    `Thank you for your payment to ${libName}. Here are your official receipt details:`,
    ``,
    `----------------------------------------`,
    `OFFICIAL PAYMENT RECEIPT #${pay.id}`,
    `----------------------------------------`,
    `Library      : ${libName}`,
    ownerName ? `Owner        : ${ownerName}` : null,
    `Date         : ${pay.date}`,
    `Student Name : ${pay.name}`,
    `Student ID   : ${student?.uid || '-'}`,
    `Phone        : ${pay.phone || '-'}`,
    `Plan / Item  : ${pay.plan}`,
    `Payment Mode : ${pay.mode}`,
    `Amount Paid  : Rs. ${Number(pay.amt).toLocaleString('en-IN')}`,
    `Status       : PAID`,
    `----------------------------------------`,
    ``,
    student?.timeSlot ? `Time Slot    : ${student.timeSlot}` : null,
    student?.end ? `Plan Valid   : Till ${student.end}` : null,
    ``,
    `Regards,`,
    ownerName ? `${ownerName} (${libName})` : libName,
  ].filter((l) => l !== null);
  return lines.join('\n');
}

function renderSignatureDataUrl(text) {
  if (typeof document === 'undefined' || !text) return null;
  try {
    const canvas = document.createElement('canvas');
    const width = 620;
    const height = 160;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.clearRect(0, 0, width, height);

    const cleanName = String(text).trim();
    const fontSize = cleanName.length > 22 ? 62 : cleanName.length > 15 ? 74 : 88;

    ctx.save();
    // Slight natural upward slant like a real fountain-pen signature
    ctx.translate(22, 102);
    ctx.rotate(-0.045);

    ctx.font = `italic ${fontSize}px "Great Vibes", "Segoe Script", "Brush Script MT", "Lucida Handwriting", cursive`;
    ctx.fillStyle = '#10233d';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(cleanName, 0, 0, width - 60);

    // Subtle ink flourish swoosh below signature
    const textW = Math.min(ctx.measureText(cleanName).width, width - 80);
    ctx.strokeStyle = 'rgba(16, 35, 61, 0.72)';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(4, 14);
    ctx.quadraticCurveTo(textW * 0.45, 2, textW * 0.96, 10);
    ctx.stroke();

    ctx.restore();
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

export function buildReceiptPdfDoc(pay, student, plan, tenant = null) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  const libName = toCleanAscii(tenant?.name || 'Library ERP');
  const ownerName = toCleanAscii(tenant?.ownerName || '');
  const libCity = toCleanAscii(tenant?.city || '');
  const libPhone = toCleanAscii(tenant?.phone || '');
  const libSubParts = [
    ownerName ? `OWNER: ${ownerName.toUpperCase()}` : null,
    libCity ? libCity.toUpperCase() : null,
    libPhone ? libPhone : null,
  ].filter(Boolean);
  const libSubLine =
    libSubParts.length > 0
      ? libSubParts.join('  |  ')
      : 'STUDENT SERVICES & LEARNING HALLS';

  const NAVY = [16, 35, 61];
  const GOLD = [198, 171, 114];
  const GOLD_DARK = [178, 134, 48];
  const MUTED_GOLD = [152, 120, 62];
  const IVORY_BG = [252, 250, 244];
  const CREAM_STRIP = [246, 242, 232];
  const CARD_BG = [254, 253, 249];
  const GREEN = [42, 180, 114];
  const SLATE_DARK = [30, 41, 59];
  const SLATE_MUTED = [71, 85, 105];

  // Warm Ivory Page Background
  doc.setFillColor(...IVORY_BG);
  doc.rect(0, 0, pageW, pageH, 'F');

  // Top & Bottom Dark Navy Bars
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pageW, 10, 'F');
  doc.rect(0, pageH - 10, pageW, 10, 'F');

  // Inner Decorative Gold Frame & Corner Brackets
  doc.setDrawColor(...GOLD);
  doc.setLineWidth(1);
  doc.rect(18, 18, pageW - 36, pageH - 36, 'S');
  doc.setLineWidth(0.5);
  doc.line(18, 29, 29, 18);
  doc.line(pageW - 29, 18, pageW - 18, 29);
  doc.line(18, pageH - 29, 29, pageH - 18);
  doc.line(pageW - 29, pageH - 18, pageW - 18, pageH - 29);

  // Left Brand Header (Dynamic Library Name & Owner Name from Super Admin registration)
  doc.setTextColor(...NAVY);
  doc.setFont('times', 'bold');
  const titleUpper = libName.toUpperCase();
  const titleFontSize = titleUpper.length > 26 ? 18 : titleUpper.length > 18 ? 20.5 : 23;
  doc.setFontSize(titleFontSize);
  const titleLines = doc.splitTextToSize(titleUpper, 315).slice(0, 2);
  if (titleLines.length === 1) {
    doc.text(titleLines[0], 36, 66);
  } else {
    doc.text(titleLines[0], 36, 56);
    doc.text(titleLines[1], 36, 80);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...MUTED_GOLD);
  const subText = doc.splitTextToSize(libSubLine, 330)[0];
  doc.text(subText, 36, titleLines.length === 1 ? 86 : 100);

  doc.setDrawColor(...GOLD);
  doc.setLineWidth(0.8);
  const lineStartX = Math.min(36 + doc.getTextWidth(subText) + 10, pageW - 210);
  if (lineStartX < pageW - 180) {
    doc.line(lineStartX, titleLines.length === 1 ? 83 : 97, pageW - 175, titleLines.length === 1 ? 83 : 97);
  }

  // Right Header: PAYMENT RECEIPT + Pill
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17.5);
  doc.setTextColor(...NAVY);
  doc.text('PAYMENT RECEIPT', pageW - 36, 54, { align: 'right' });

  const idLabel = `#${pay.id}`;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  const idWidth = doc.getTextWidth(idLabel);
  doc.setTextColor(...GOLD_DARK);
  doc.text(idLabel, pageW - 36, 72, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...SLATE_MUTED);
  doc.text('Receipt Number: ', pageW - 36 - idWidth, 72, { align: 'right' });

  doc.setTextColor(...SLATE_DARK);
  doc.setFontSize(10);
  doc.text(`Date: ${toCleanAscii(pay.date)}`, pageW - 36, 89, {
    align: 'right',
  });

  // Green PAID Pill
  const modeUpper = toCleanAscii(pay.mode || 'CASH').toUpperCase();
  const pillText = `PAID - ${modeUpper}`;
  const pillW = Math.max(96, doc.getTextWidth(pillText) + 26);
  doc.setFillColor(...GREEN);
  doc.roundedRect(pageW - 36 - pillW, 99, pillW, 21, 10.5, 10.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(pillText, pageW - 36 - pillW / 2, 113, { align: 'center' });

  // Horizontal Meta Info Strip with Double Borders
  const stripY = 144;
  const stripH = 52;
  doc.setFillColor(...CREAM_STRIP);
  doc.rect(36, stripY, pageW - 72, stripH, 'F');

  doc.setDrawColor(...NAVY);
  doc.setLineWidth(1.8);
  doc.line(36, stripY, pageW - 36, stripY);
  doc.line(36, stripY + stripH, pageW - 36, stripY + stripH);

  doc.setDrawColor(...GOLD);
  doc.setLineWidth(0.8);
  doc.line(36, stripY + 3.5, pageW - 36, stripY + 3.5);
  doc.line(36, stripY + stripH - 3.5, pageW - 36, stripY + stripH - 3.5);

  const drawLabelValueBullet = (x, y, label, val) => {
    doc.setFillColor(...SLATE_DARK);
    doc.circle(x, y - 3.2, 1.8, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(...SLATE_DARK);
    doc.text(label, x + 8, y);
    const lw = doc.getTextWidth(label);
    doc.setFont('helvetica', 'bold');
    doc.text(toCleanAscii(val), x + 8 + lw, y);
  };

  drawLabelValueBullet(48, stripY + 22, 'Receipt Number: ', `#${pay.id}`);
  drawLabelValueBullet(48, stripY + 39, 'Date: ', pay.date || '-');
  drawLabelValueBullet(pageW / 2 + 12, stripY + 22, 'Payment Mode: ', pay.mode || '-');
  drawLabelValueBullet(pageW / 2 + 12, stripY + 39, 'Status: ', 'PAID (Full)');

  // Side-by-Side Detail Boxes
  const boxY = 216;
  const boxH = 160;
  const boxGap = 16;
  const boxW = (pageW - 72 - boxGap) / 2;
  const leftX = 36;
  const rightX = 36 + boxW + boxGap;

  const drawDoubleGoldCard = (x, y, w, h) => {
    doc.setFillColor(...CARD_BG);
    doc.setDrawColor(...GOLD);
    doc.setLineWidth(1);
    doc.roundedRect(x, y, w, h, 5, 5, 'FD');
    doc.setLineWidth(0.4);
    doc.roundedRect(x + 2.5, y + 2.5, w - 5, h - 5, 3.5, 3.5, 'S');
  };

  drawDoubleGoldCard(leftX, boxY, boxW, boxH);
  drawDoubleGoldCard(rightX, boxY, boxW, boxH);

  // Left Box: BILLED TO / STUDENT DETAILS
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...NAVY);
  doc.text('BILLED TO / STUDENT DETAILS', leftX + 16, boxY + 24);
  doc.setDrawColor(...GOLD);
  doc.setLineWidth(0.6);
  doc.line(leftX + 14, boxY + 32, leftX + boxW - 14, boxY + 32);

  // Student Name bullet
  doc.setFillColor(...NAVY);
  doc.circle(leftX + 20, boxY + 51, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...NAVY);
  doc.text(toCleanAscii(pay.name || student?.name || '-'), leftX + 29, boxY + 55);

  const drawSimpleBullet = (x, y, text, maxW) => {
    doc.setFillColor(...SLATE_DARK);
    doc.circle(x, y - 3.2, 1.7, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.8);
    doc.setTextColor(...SLATE_DARK);
    const clipped = doc.splitTextToSize(toCleanAscii(text), maxW)[0] || '-';
    doc.text(clipped, x + 9, y);
  };

  drawSimpleBullet(leftX + 20, boxY + 78, `Student ID: ${student?.uid || '-'}`, boxW - 36);
  drawSimpleBullet(leftX + 20, boxY + 99, `Phone: ${pay.phone || student?.phone || '-'}`, boxW - 36);
  drawSimpleBullet(leftX + 20, boxY + 120, `Email: ${pay.email || student?.email || '-'}`, boxW - 36);
  drawSimpleBullet(leftX + 20, boxY + 141, `ID Proof: ${student?.idProof || '-'}`, boxW - 36);

  // Right Box: MEMBERSHIP INFO + Mini Gold Calendar Icon
  const calX = rightX + 16;
  const calY = boxY + 14;
  doc.setDrawColor(...GOLD_DARK);
  doc.setFillColor(246, 237, 214);
  doc.setLineWidth(0.7);
  doc.roundedRect(calX, calY, 12, 11, 1.5, 1.5, 'FD');
  doc.line(calX, calY + 3.5, calX + 12, calY + 3.5);
  doc.line(calX + 3.5, calY - 1.5, calX + 3.5, calY + 1);
  doc.line(calX + 8.5, calY - 1.5, calX + 8.5, calY + 1);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...NAVY);
  doc.text('MEMBERSHIP INFO', rightX + 34, boxY + 24);
  doc.setDrawColor(...GOLD);
  doc.setLineWidth(0.6);
  doc.line(rightX + 14, boxY + 32, rightX + boxW - 14, boxY + 32);

  const rawSlot = student?.timeSlot || '-';
  const cleanSlot = toCleanAscii(rawSlot);
  const validityStr =
    student?.start && student?.end
      ? `${student.start} to ${student.end}`
      : pay.date || '-';
  const durationTitle = plan
    ? !plan.days
      ? 'One-time'
      : `${plan.days} ${plan.days === 1 ? 'Day' : 'Days'}`
    : '-';
  const accessStr =
    plan?.type === 'facility'
      ? 'Facility Add-on Access'
      : 'Dedicated Study Hall Access';

  drawSimpleBullet(rightX + 20, boxY + 55, `Plan: ${pay.plan || '-'}`, boxW - 36);
  drawSimpleBullet(rightX + 20, boxY + 78, `Time Slot: ${cleanSlot}`, boxW - 36);
  drawSimpleBullet(rightX + 20, boxY + 99, `Validity: ${validityStr}`, boxW - 36);
  drawSimpleBullet(rightX + 20, boxY + 120, `Duration: ${durationTitle}`, boxW - 36);
  drawSimpleBullet(rightX + 20, boxY + 141, `Access: ${accessStr}`, boxW - 36);

  const totalAmt = Number(pay.amt) || 0;

  // Itemized Table
  const tableTop = 402;
  const tableW = pageW - 72;
  const col1End = 304;
  const col2End = 376;
  const col3End = 446;

  doc.setFillColor(...NAVY);
  doc.rect(36, tableTop, tableW, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.8);
  doc.text('DESCRIPTION', 48, tableTop + 18);
  doc.text('DURATION', (col1End + col2End) / 2, tableTop + 18, { align: 'center' });
  doc.text('MODE', (col2End + col3End) / 2, tableTop + 18, { align: 'center' });
  doc.text('AMOUNT', pageW - 48, tableTop + 18, { align: 'right' });

  const rowTop = tableTop + 28;
  const rowH = 48;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.7);
  doc.rect(36, rowTop, tableW, rowH, 'FD');

  // Column dividers
  doc.line(col1End, rowTop, col1End, rowTop + rowH);
  doc.line(col2End, rowTop, col2End, rowTop + rowH);
  doc.line(col3End, rowTop, col3End, rowTop + rowH);

  const planNameClean = toCleanAscii(pay.plan || '-');
  const descTitle =
    plan?.type === 'seat' && !planNameClean.toLowerCase().includes('membership')
      ? `${planNameClean} Membership`
      : planNameClean;
  const descSub =
    cleanSlot !== '-' ? cleanSlot : 'Library Study Hall & Membership Service';

  doc.setTextColor(...SLATE_DARK);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.8);
  doc.text(descTitle, 48, rowTop + 21);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(...SLATE_MUTED);
  doc.text(descSub, 48, rowTop + 36);

  const durLower = plan
    ? !plan.days
      ? 'One-time'
      : `${plan.days} ${plan.days === 1 ? 'day' : 'days'}`
    : '-';

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...SLATE_DARK);
  doc.text(durLower, (col1End + col2End) / 2, rowTop + 28, { align: 'center' });
  doc.text(toCleanAscii(pay.mode || '-'), (col2End + col3End) / 2, rowTop + 28, {
    align: 'center',
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(`Rs. ${formatTotalInr(totalAmt)}`, pageW - 48, rowTop + 28, {
    align: 'right',
  });

  // Total Paid Summary Box (Right Aligned, No GST)
  const sumW = 286;
  const sumH = 74;
  const sumX = pageW - 36 - sumW;
  const sumY = 502;
  drawDoubleGoldCard(sumX, sumY, sumW, sumH);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...NAVY);
  doc.text('TOTAL AMOUNT PAID:', sumX + 16, sumY + 32);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15.5);
  doc.setTextColor(...GOLD_DARK);
  doc.text(`Rs. ${formatTotalInr(totalAmt)}`, sumX + sumW - 16, sumY + 32, {
    align: 'right',
  });

  doc.setDrawColor(...GOLD);
  doc.setLineWidth(0.6);
  doc.line(sumX + 14, sumY + 44, sumX + sumW - 14, sumY + 44);

  doc.setFont('helvetica', 'oblique');
  doc.setFontSize(8.2);
  doc.setTextColor(...SLATE_DARK);
  doc.text(
    `Amount in Words: ${numberToIndianWords(totalAmt)}`,
    sumX + sumW - 16,
    sumY + 60,
    { align: 'right' }
  );

  // Authorized / Owner Signature Block (Handwritten Signature Style)
  if (ownerName || libName) {
    const sigX = 36;
    const sigY = 554;
    const sigLabel = ownerName || 'Authorized Signatory';
    const sigDataUrl = renderSignatureDataUrl(sigLabel);

    if (sigDataUrl) {
      doc.addImage(sigDataUrl, 'PNG', sigX - 2, sigY - 48, 190, 49);
    } else {
      doc.setFont('times', 'italic');
      doc.setFontSize(22);
      doc.setTextColor(...NAVY);
      doc.text(sigLabel, sigX + 2, sigY - 10);
    }

    doc.setDrawColor(...GOLD);
    doc.setLineWidth(0.75);
    doc.line(sigX, sigY, sigX + 195, sigY);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(...NAVY);
    doc.text(ownerName ? `Owner, ${libName}` : libName, sigX, sigY + 14);
  }

  // Footer Note Banner
  const footY = 606;
  const footH = 34;
  doc.setFillColor(...CREAM_STRIP);
  doc.setDrawColor(...GOLD);
  doc.setLineWidth(0.8);
  doc.roundedRect(36, footY, pageW - 72, footH, 5, 5, 'FD');

  doc.setFont('helvetica', 'oblique');
  doc.setFontSize(9.5);
  doc.setTextColor(...SLATE_DARK);
  doc.text(
    `This is a computer-generated receipt issued by ${libName}. Thank you for studying with us!`,
    pageW / 2,
    footY + 21,
    { align: 'center' }
  );

  return doc;
}

export const makeReceiptFileName = (pay, tenant) => {
  const slug = toCleanAscii(tenant?.name || 'Library')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'Library';
  return `${slug}-Receipt-${pay.id}.pdf`;
};

export function downloadReceiptPdf(pay, student, plan, tenant = null) {
  const doc = buildReceiptPdfDoc(pay, student, plan, tenant);
  doc.save(makeReceiptFileName(pay, tenant));
}

export function getReceiptPdfFile(pay, student, plan, tenant = null) {
  const doc = buildReceiptPdfDoc(pay, student, plan, tenant);
  const blob = doc.output('blob');
  return new File([blob], makeReceiptFileName(pay, tenant), {
    type: 'application/pdf',
  });
}

export function getReceiptPdfBase64(pay, student, plan, tenant = null) {
  const doc = buildReceiptPdfDoc(pay, student, plan, tenant);
  const dataUri = doc.output('datauristring');
  const commaIdx = dataUri.indexOf(',');
  return {
    base64: commaIdx >= 0 ? dataUri.slice(commaIdx + 1) : dataUri,
    fileName: makeReceiptFileName(pay, tenant),
  };
}
