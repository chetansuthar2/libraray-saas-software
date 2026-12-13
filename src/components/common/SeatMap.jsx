import React from 'react';
import { useLibrary } from '../../context/LibraryContext';
import { getOccupant, getSeatRow, ini, tm } from '../../utils/library';

export function SeatMap({
  shift,
  clickable = false,
  mine = null,
  onSeatInspect = null,
  includeLiveCheckins = false,
  liveOnly = false,
}) {
  const { state, pick, setPick, showToast } = useLibrary();

  const rows = [...new Set(state.seats.map((q) => getSeatRow(q)))];
  const gapIndex = Math.max(1, Math.floor((state.seatsPerRow || 6) / 2)) - 1;

  return (
    <>
      <div className="room">
        {rows.map((row) => {
          const rowSeats = state.seats.filter((q) => getSeatRow(q) === row);
          return (
            <div className="rr" key={row}>
              <span className="rl">{row}</span>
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
                const dot = Boolean(liveAtt || (!liveOnly && occ?.isWalkin));
                const label = isMine
                  ? 'You'
                  : occ
                  ? mine
                    ? 'taken'
                    : ini(occ.name)
                  : 'free';

                const className = [
                  'seat',
                  i === gapIndex && rowSeats.length > 3 ? 'gap' : '',
                  occ ? 'x' : '',
                  isMine ? 'mine' : '',
                  dot ? 'in' : '',
                  clickable && pick === q ? 'pick' : '',
                ]
                  .filter(Boolean)
                  .join(' ');

                if (clickable) {
                  return (
                    <button
                      key={q}
                      type="button"
                      className={className}
                      disabled={Boolean(occ)}
                      onClick={() => setPick(q)}
                    >
                      {q}
                      <small>{label}</small>
                    </button>
                  );
                }

                const msg = isMine
                  ? 'This is your seat'
                  : occ
                  ? mine
                    ? `${q} is taken`
                    : liveOnly && liveAtt
                    ? `${q}: ${occ.name} is sitting here since ${tm(liveAtt.in)}`
                    : occ.isWalkin
                    ? `${q}: ${occ.name} (1-day walk-in today)`
                    : `${q}: ${occ.name} (${liveAtt ? 'sitting now' : 'till ' + occ.end})`
                  : liveOnly
                  ? `${q}: Empty — nobody is sitting here`
                  : `${q} is free for this shift`;

                return (
                  <button
                    key={q}
                    type="button"
                    className={className}
                    onClick={() => {
                      showToast(msg);
                      if (onSeatInspect) onSeatInspect(q);
                    }}
                  >
                    {q}
                    <small>{label}</small>
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
      <div className="leg">
        <span>
          <i />
          {liveOnly ? 'Empty (nobody sitting)' : 'Free'}
        </span>
        <span>
          <i className="x" />
          {liveOnly ? 'Occupied (sitting now)' : 'Taken (booked)'}
        </span>
        {mine && (
          <span>
            <i className="p" />
            Your seat
          </span>
        )}
        {clickable && (
          <span>
            <i className="p" />
            Selected
          </span>
        )}
        <span>
          <i className="d" />
          Someone is sitting now
        </span>
      </div>
    </>
  );
}
