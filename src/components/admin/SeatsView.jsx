import React, { useState } from 'react';
import { useLibrary } from '../../context/LibraryContext';
import { getSeatRow, makeSeatQrValue } from '../../utils/library';
import { downloadAllSeatQrsPdf } from '../../utils/seatQrPdf';
import { QrCode, downloadQrPng } from '../common/QrCode';
import { DownloadIcon, NavIcon } from '../common/Icons';

export function SeatsView() {
  const {
    state,
    openSeatLayoutModal,
    showToast,
  } = useLibrary();

  const [rowFilter, setRowFilter] = useState('all');
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const currentRows = [...new Set(state.seats.map((q) => getSeatRow(q)))];
  const currentCols = state.seatsPerRow || 6;
  const totalPdfPages = Math.max(1, Math.ceil(state.seats.length / 20));

  const visibleSeats =
    rowFilter === 'all'
      ? state.seats
      : state.seats.filter((q) => getSeatRow(q) === rowFilter);

  const handleCopyQr = async (seat, qrVal) => {
    try {
      await navigator.clipboard.writeText(qrVal);
      showToast(`Copied QR code for Seat ${seat}`);
    } catch {
      showToast(`QR code: ${qrVal}`);
    }
  };

  const handleDownloadAllPdf = async () => {
    if (downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      await downloadAllSeatQrsPdf(state.seats, state.qrSecret);
      showToast(
        `Downloaded A4 PDF with all ${state.seats.length} seat QR codes (${totalPdfPages} page${totalPdfPages > 1 ? 's' : ''})`
      );
    } catch {
      showToast('Could not generate PDF. Please try again.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <>
      <div className="att-kpis no-print">
        <div className="att-stat-card">
          <div className="att-stat-ic nv">
            <NavIcon name="seat" />
          </div>
          <div className="att-stat-body">
            <span>Total seats</span>
            <b>{state.seats.length}</b>
            <small>
              {state.seats[0] || 'A1'} to {state.seats[state.seats.length - 1] || 'A1'}
            </small>
          </div>
        </div>

        <div className="att-stat-card">
          <div className="att-stat-ic gn">
            <NavIcon name="dash" />
          </div>
          <div className="att-stat-body">
            <span>Rows × Columns</span>
            <b>
              {currentRows.length}{' '}
              <small className="att-cap">× {currentCols}</small>
            </b>
            <small>
              Rows {currentRows[0] || 'A'}–{currentRows[currentRows.length - 1] || 'A'} · {currentCols} seats per row
            </small>
          </div>
        </div>

        <div className="att-stat-card">
          <div className="att-stat-ic ac">
            <NavIcon name="att" />
          </div>
          <div className="att-stat-body">
            <span>A4 QR PDF layout</span>
            <b>
              {totalPdfPages}{' '}
              <small className="att-cap">A4 page{totalPdfPages > 1 ? 's' : ''}</small>
            </b>
            <small>4 per row · 5 rows (20 QRs) per page</small>
          </div>
        </div>
      </div>

      <div className="bar2 no-print" style={{ justifyContent: 'space-between' }}>
        <div className="chips">
          <button
            type="button"
            className={`fc ${rowFilter === 'all' ? 'on' : ''}`}
            onClick={() => setRowFilter('all')}
          >
            All <b>{state.seats.length}</b>
          </button>
          {currentRows.map((r) => (
            <button
              key={r}
              type="button"
              className={`fc ${rowFilter === r ? 'on' : ''}`}
              onClick={() => setRowFilter(r)}
            >
              Row {r}
            </button>
          ))}
        </div>

        <div className="row">
          <button
            type="button"
            className="b s"
            disabled={downloadingPdf}
            onClick={handleDownloadAllPdf}
          >
            <DownloadIcon />
            {downloadingPdf ? 'Generating PDF...' : 'Download All QRs PDF (A4)'}
          </button>
          <button
            type="button"
            className="b"
            onClick={openSeatLayoutModal}
          >
            + Configure Seats
          </button>
        </div>
      </div>

      <div className="card print-area">
        <div className="card-head no-print">
          <div>
            <h2>Seat QR Codes ({visibleSeats.length})</h2>
            <div className="att-sub">
              4 stickers per row · Print all together cleanly in A4 PDF format
            </div>
          </div>
        </div>

        <div className="qr-grid">
          {visibleSeats.map((q) => {
            const qrVal = makeSeatQrValue(q, state.qrSecret);
            const rowLabel = getSeatRow(q);
            return (
              <div key={q} className="qr-card">
                <div className="qr-card-head">
                  <b>Seat {q}</b>
                  <span className="qr-row-pill">Row {rowLabel}</span>
                </div>

                <div className="qr-frame">
                  <QrCode value={qrVal} size={132} />
                </div>

                <div className="qr-scan-hint">Scan for Entry / Exit</div>

                <div
                  className="row no-print"
                  style={{ width: '100%', gap: '8px' }}
                >
                  <button
                    type="button"
                    className="b s sm qr-act-btn"
                    onClick={() => downloadQrPng(qrVal, `seat-${q}-qr.png`)}
                  >
                    Download PNG
                  </button>
                  <button
                    type="button"
                    className="b s sm qr-act-btn"
                    onClick={() => handleCopyQr(q, qrVal)}
                  >
                    Copy
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
