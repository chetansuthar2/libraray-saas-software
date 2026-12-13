import React from 'react';
import { useLibrary } from '../../context/LibraryContext';
import { SH, getFreeSeats } from '../../utils/library';
import { SeatMap } from '../common/SeatMap';

export function StudentSeatsView() {
  const { state, currentStudent: s, seatShift, setSeatShift } = useLibrary();
  if (!s) return null;

  const freeSeats = getFreeSeats(state.seats, state.students, state.plans, seatShift);
  const insideCount = state.att.filter((x) => !x.out).length;
  const open = state.att.find((x) => x.sid === s.id && !x.out);

  return (
    <>
      <div className="seg">
        {Object.entries(SH).map(([key, v]) => (
          <button
            key={key}
            type="button"
            className={key === seatShift ? 'on' : ''}
            onClick={() => setSeatShift(key)}
          >
            {v.n}
          </button>
        ))}
      </div>
      <div className="card">
        <h2>
          {freeSeats.length} seats free for this shift · {insideCount} people
          sitting now
        </h2>
        <SeatMap shift={seatShift} clickable={false} mine={s.seat || open?.seat || null} />
      </div>
    </>
  );
}

