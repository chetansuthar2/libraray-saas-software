import React from 'react';
import { useLibrary } from '../../context/LibraryContext';
import {
  getExpectedExitTime,
  getOccupant,
  getSeatRow,
  ini,
  tm,
} from '../../utils/library';

function SeatPodIcon({ occupied }) {
  return (
    <svg
      className="seat-svg"
      viewBox="0 0 24 24"
      width="17"
      height="17"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 10V6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v4" />
      <path d="M4 11h16a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1Z" />
      <path d="M6 16v4M18 16v4" />
      {occupied && <circle cx="12" cy="7.5" r="1.4" fill="currentColor" stroke="none" />}
    </svg>
  );
}

export function SeatMap({
  shift,
  clickable = false,
  mine = null,
  onSeatInspect = null,
  includeLiveCheckins = false,
  liveOnly = false,
  filterMode = 'all',
  inspectedSeat = null,
}) {
  const { state, pick, setPick, showToast } = useLibrary();

  const rows = [...new Set(state.seats.map((q) => getSeatRow(q)))];
  const gapIndex = Math.max(1, Math.floor((state.seatsPerRow || 6) / 2)) - 1;

  return (
    <>
      <div className="room">
        <div className="room-front">
          <span>Quiet Study Hall · Front Desk &amp; Entrance</span>
        </div>

        {rows.map((row, rowIdx) => {
          const rowSeats = state.seats.filter((q) => getSeatRow(q) === row);
          return (
            <div className="rr" key={row}>
              <span className="rl">{row}</span>
              <div className="rr-seats">
                {rowSeats.map((q, i) => {
                  const liveAtt = state.att.find((x) => !x.out && x.seat === q);
                  const liveStudent = liveAtt
                    ? state.students.find((s) => s.id === liveAtt.sid)
                    : null;
                  const shiftOcc = liveOnly
                    ? null
                    : getOccupant(
                        state.students,
                        state.plans,
                        q,
                        shift,
                        state.walkins || []
                      );
                  const occ = liveOnly
                    ? liveStudent || (liveAtt ? { name: 'Member' } : null)
                    : shiftOcc || (includeLiveCheckins ? liveStudent : null);
                  const isMine = mine === q;
                  const isLiveSitting = Boolean(liveAtt || (!liveOnly && occ?.isWalkin));
                  const isOccupied = Boolean(occ);
                  const exitTime =
                    isLiveSitting && occ
                      ? getExpectedExitTime(occ, state.plans) || '11:00 PM'
                      : '';

                  const label = isMine
                    ? 'You'
                    : occ
                    ? mine !== null
                      ? isLiveSitting
                        ? 'Sitting'
                        : 'Booked'
                      : ini(occ.name)
                    : 'Free';

                  const isDimmed =
                    (filterMode === 'free' && (isOccupied || isMine)) ||
                    (filterMode === 'taken' && !isOccupied && !isMine);

                  const className = [
                    'seat',
                    isOccupied ? 'x' : 'free',
                    isMine ? 'mine' : '',
                    isLiveSitting ? 'in' : '',
                    clickable && pick === q ? 'pick' : '',
                    inspectedSeat === q ? 'inspected' : '',
                    isDimmed ? 'dim' : '',
                  ]
                    .filter(Boolean)
                    .join(' ');

                  const msg = isMine
                    ? `Your seat (${q}) · Exit time: ${exitTime || '11:00 PM'}`
                    : occ
                    ? mine !== null
                      ? isLiveSitting
                        ? `${q}: Student sitting · Expected exit at ${exitTime}`
                        : `${q}: Booked for this shift`
                      : liveOnly && liveAtt
                      ? `${q}: ${occ.name} sitting since ${tm(liveAtt.in)} (Exit ${exitTime})`
                      : occ.isWalkin
                      ? `${q}: ${occ.name} (1-day walk-in today)`
                      : `${q}: ${occ.name} (${liveAtt ? 'sitting now' : 'till ' + occ.end})`
                    : liveOnly
                    ? `${q}: Free — nobody is sitting here`
                    : `${q} is free & available for this shift`;

                  const seatNode = clickable ? (
                    <button
                      type="button"
                      className={className}
                      disabled={isOccupied}
                      onClick={() => setPick(q)}
                    >
                      <span className="seat-head">
                        <SeatPodIcon occupied={isOccupied} />
                        <span className="seat-dot" />
                      </span>
                      <span className="seat-id">{q}</span>
                      <span className="seat-pill">{label}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={className}
                      onClick={() => {
                        showToast(msg);
                        if (onSeatInspect) {
                          onSeatInspect({
                            seat: q,
                            row,
                            isMine,
                            isOccupied,
                            isLiveSitting,
                            exitTime,
                            since: liveAtt ? tm(liveAtt.in) : null,
                          });
                        }
                      }}
                    >
                      <span className="seat-head">
                        <SeatPodIcon occupied={isOccupied || isMine} />
                        <span className="seat-dot" />
                      </span>
                      <span className="seat-id">{q}</span>
                      {mine !== null && exitTime ? (
                        <span className="seat-exit">
                          <span className="seat-exit-lbl">Exit </span>
                          <span className="seat-exit-tm">{exitTime}</span>
                        </span>
                      ) : (
                        <span className="seat-pill">{label}</span>
                      )}
                    </button>
                  );

                  const showAisle = i === gapIndex && rowSeats.length > 3;
                  return (
                    <React.Fragment key={q}>
                      {seatNode}
                      {showAisle && (
                        <div className="room-aisle" aria-hidden="true">
                          {rowIdx === 0 && <span>Walkway</span>}
                        </div>
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <div className="leg">
        <span className="leg-pill free">
          <i className="f" />
          {liveOnly ? 'Free (No one sitting)' : 'Free (Available)'}
        </span>
        {!liveOnly && (
          <span className="leg-pill taken">
            <i className="x" />
            Booked (Taken)
          </span>
        )}
        <span className="leg-pill live">
          <i className="d" />
          Sitting now (Exit time shown)
        </span>
        {mine && (
          <span className="leg-pill mine">
            <i className="p" />
            Your seat
          </span>
        )}
        {clickable && (
          <span className="leg-pill mine">
            <i className="p" />
            Selected
          </span>
        )}
      </div>
    </>
  );
}
