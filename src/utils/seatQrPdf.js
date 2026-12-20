import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { makeSeatQrUrl, makeSeatQrValue } from './library';

/**
 * Generates an A4 multi-page PDF containing QR sticker cards for all seats.
 * Layout: 4 columns per row, 5 rows per A4 portrait page (20 seats/page),
 * with generous margins so cards never split or overlap across pages.
 */
export async function downloadAllSeatQrsPdf(seats, qrSecret, tenantId = '') {
  if (!Array.isArray(seats) || seats.length === 0) return;

  const doc = new jsPDF({
    unit: 'mm',
    format: 'a4',
    orientation: 'portrait',
  });

  const PAGE_W = 210;
  const MARGIN_X = 12;
  const CONTENT_W = PAGE_W - MARGIN_X * 2; // 186 mm
  const COLS = 4;
  const ROWS_PER_PAGE = 5;
  const PER_PAGE = COLS * ROWS_PER_PAGE; // 20 per page

  const GAP_X = 4;
  const GAP_Y = 4;
  const CARD_W = (CONTENT_W - GAP_X * (COLS - 1)) / COLS; // 43.5 mm
  const CARD_H = 49; // 5 * 49 + 4 * 4 = 261 mm body
  const START_Y = 24;

  // Generate high-res QR PNG data URLs for all seats upfront
  const qrImages = await Promise.all(
    seats.map(async (seat) => {
      const qrUrl = makeSeatQrUrl(seat, qrSecret, tenantId);
      const payload = makeSeatQrValue(seat, qrSecret);
      const dataUrl = await QRCode.toDataURL(qrUrl, {
        width: 300,
        margin: 1,
        errorCorrectionLevel: 'M',
        color: {
          dark: '#0e1b2c',
          light: '#ffffff',
        },
      });
      return { seat, payload, dataUrl };
    })
  );

  const totalPages = Math.max(1, Math.ceil(qrImages.length / PER_PAGE));

  const drawPageHeader = (pageIndex) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(14, 27, 44);
    doc.text('Library ERP — Seat QR Codes', MARGIN_X, 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `A4 Sheet · 4 per row · ${seats.length} total seats`,
      MARGIN_X,
      17.5
    );

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(`Page ${pageIndex + 1} of ${totalPages}`, PAGE_W - MARGIN_X, 15, {
      align: 'right',
    });

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.35);
    doc.line(MARGIN_X, 20, PAGE_W - MARGIN_X, 20);
  };

  for (let p = 0; p < totalPages; p++) {
    if (p > 0) doc.addPage();
    drawPageHeader(p);

    const slice = qrImages.slice(p * PER_PAGE, (p + 1) * PER_PAGE);
    slice.forEach((item, idx) => {
      const row = Math.floor(idx / COLS);
      const col = idx % COLS;
      const x = MARGIN_X + col * (CARD_W + GAP_X);
      const y = START_Y + row * (CARD_H + GAP_Y);

      // Card container
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.35);
      doc.roundedRect(x, y, CARD_W, CARD_H, 2.5, 2.5, 'FD');

      // Soft light header strip (ink-friendly, clean contrast)
      doc.setFillColor(241, 245, 249);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.25);
      doc.roundedRect(x + 2, y + 2, CARD_W - 4, 7, 1.5, 1.5, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(14, 27, 44);
      doc.text(`SEAT ${item.seat}`, x + CARD_W / 2, y + 6.7, {
        align: 'center',
      });

      // QR Code image
      const qrSize = 31;
      const qrX = x + (CARD_W - qrSize) / 2;
      const qrY = y + 10.2;
      doc.addImage(item.dataUrl, 'PNG', qrX, qrY, qrSize, qrSize);

      // Footer text inside card
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(71, 85, 105);
      doc.text('Scan for Entry / Exit', x + CARD_W / 2, y + 44, {
        align: 'center',
      });

      doc.setFont('courier', 'normal');
      doc.setFontSize(5.4);
      doc.setTextColor(100, 116, 139);
      doc.text(item.payload, x + CARD_W / 2, y + 47.2, {
        align: 'center',
      });
    });
  }

  doc.save(`Library-Seat-QRs-${seats.length}-A4.pdf`);
}
