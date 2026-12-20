import React, { useMemo, useState } from 'react';
import { useLibrary } from '../../context/LibraryContext';
import { getSeatRow } from '../../utils/library';
import { downloadAllSeatQrsPdf } from '../../utils/seatQrPdf';
import { SeatMap } from '../common/SeatMap';
import { DownloadIcon, NavIcon } from '../common/Icons';

export function SeatsView() {
  const {
    state,
    activeTenant,
    openSeatLayoutModal,
    openProfileModal,
    adminCheckInOut,
    showToast,
  } = useLibrary();

  const [filterMode, setFilterMode] = useState('all'); // 'all' | 'free' | 'taken'
  const [inspected, setInspected] = useState(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const currentRows = useMemo(
    () => [...new Set(state.seats.map((q) => getSeatRow(q)))],
    [state.seats]
  );
  const currentCols = state.seatsPerRow || 6;
  const totalPdfPages = Math.max(1, Math.ceil(state.seats.length / 20));

  const liveAtts = state.att.filter((x) => !x.out && x.seat);
  const occupiedSet = new Set(liveAtts.map((x) => x.seat));
  const occupiedCount = occupiedSet.size;
  const freeCount = Math.max(0, state.seats.length - occupiedCount);
  const occPct = state.seats.length
    ? Math.round((occupiedCount / state.seats.length) * 100)
    : 0;

  const inspectedAtt = inspected
    ? liveAtts.find((x) => x.seat === inspected.seat) || null
    : null;
  const inspectedStudent = inspectedAtt
    ? state.students.find((s) => s.id === inspectedAtt.sid) || null
    : null;

  const handleDownloadAllPdf = async () => {
    if (downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      await downloadAllSeatQrsPdf(state.seats, state.qrSecret, activeTenant?.id);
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
      {/* Clean 3-Card Live Seat Summary */}
      <div className="att-kpis seat-kpis no-print">
        <div className="att-stat-card">
          <div className="att-stat-ic nv">
            <NavIcon name="seat" />
          </div>
          <div className="att-stat-body">
            <span>Total seats</span>
            <b>{state.seats.length}</b>
            <small>
              {currentRows.length} rows × {currentCols} cols
            </small>
          </div>
        </div>

        <div className="att-stat-card">
          <div className="att-stat-ic gn">
            <NavIcon name="dash" />
          </div>
          <div className="att-stat-body">
            <span>Free now</span>
            <b>{freeCount}</b>
            <small>Ready to sit</small>
          </div>
        </div>

        <div className="att-stat-card">
          <div className="att-stat-ic ac">
            <NavIcon name="stu" />
          </div>
          <div className="att-stat-body">
            <span>Occupied</span>
            <b>
              {occupiedCount}{' '}
              <small className="att-cap">({occPct}%)</small>
            </b>
            <small>Live sitting now</small>
          </div>
        </div>
      </div>

      {/* Sleek Responsive Action Toolbar */}
      <div className="seat-toolbar no-print">
        <div className="seat-seg" role="tablist" aria-label="Filter seats">
          <button
            type="button"
            role="tab"
            aria-selected={filterMode === 'all'}
            className={filterMode === 'all' ? 'on' : ''}
            onClick={() => setFilterMode('all')}
          >
            All <span>{state.seats.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filterMode === 'free'}
            className={filterMode === 'free' ? 'on' : ''}
            onClick={() => setFilterMode('free')}
          >
            Free <span>{freeCount}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filterMode === 'taken'}
            className={filterMode === 'taken' ? 'on' : ''}
            onClick={() => setFilterMode('taken')}
          >
            Occupied <span>{occupiedCount}</span>
          </button>
        </div>

        <div className="seat-actions">
          <button
            type="button"
            className="b s"
            disabled={downloadingPdf}
            onClick={handleDownloadAllPdf}
          >
            <DownloadIcon />
            <span>{downloadingPdf ? 'Generating...' : 'Download QRs (PDF)'}</span>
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

      {/* Live Study Hall Seat Chart */}
      <div className="card seat-only-card">
        <div className="card-head seat-card-head">
          <div>
            <h2>Live Seat Chart</h2>
            <div className="att-sub">
              Tap any seat to inspect live student occupancy · Green = Free, Red = Occupied
            </div>
          </div>
          <div className="hist-summary-pills">
            <span className="hist-stat-pill gn">{freeCount} Free</span>
            <span className="hist-stat-pill rd">{occupiedCount} Sitting</span>
          </div>
        </div>

        {inspected && (
          <div className="seat-inspect-bar">
            <div className="seat-inspect-info">
              <span className={`tag ${inspected.isOccupied ? 'rd' : 'gn'}`}>
                Seat {inspected.seat} · {inspected.isOccupied ? 'Occupied' : 'Free'}
              </span>
              {inspected.isOccupied ? (
                <span>
                  <b>{inspectedStudent ? inspectedStudent.name : 'Student'}</b>
                  {inspected.since ? ` · Since ${inspected.since}` : ''}
                  {inspected.exitTime ? ` · Exit ${inspected.exitTime}` : ''}
                </span>
              ) : (
                <span className="mu">No one is sitting at this desk right now.</span>
              )}
            </div>
            <div className="row" style={{ gap: '8px', flexWrap: 'nowrap' }}>
              {inspectedStudent && (
                <>
                  <button
                    type="button"
                    className="b s sm"
                    onClick={() => openProfileModal(inspectedStudent.id)}
                  >
                    Profile
                  </button>
                  <button
                    type="button"
                    className="b sm"
                    onClick={() => {
                      adminCheckInOut('out', inspectedStudent.phone, inspected.seat);
                      setInspected(null);
                    }}
                  >
                    Check out
                  </button>
                </>
              )}
              <button
                type="button"
                className="b s sm"
                onClick={() => setInspected(null)}
              >
                ✕
              </button>
            </div>
          </div>
        )}

        <SeatMap
          liveOnly={true}
          clickable={false}
          filterMode={filterMode}
          inspectedSeat={inspected?.seat || null}
          onSeatInspect={(info) => setInspected(info)}
        />
      </div>
    </>
  );
}
