import React from 'react';
import { useLibrary } from '../../context/LibraryContext';
import { SeatMap } from '../common/SeatMap';

export function StudentSeatsView() {
  const { state, currentStudent: s } = useLibrary();
  if (!s) return null;

  const liveAtts = state.att.filter((x) => !x.out && x.seat);
  const occupiedSet = new Set(liveAtts.map((x) => x.seat));
  const freeCount = Math.max(0, state.seats.length - occupiedSet.size);
  const open = state.att.find((x) => x.sid === s.id && !x.out);
  const mySeat = open?.seat || '';

  return (
    <div className="card seat-only-card">
      <div className="card-head seat-card-head">
        <div>
          <h2>Study Hall Seat Chart</h2>
          <div className="att-sub">
            Live desk availability · Occupied seats show student exit time
          </div>
        </div>
        <div className="hist-summary-pills">
          <span className="hist-stat-pill gn">{freeCount} Free</span>
          <span className="hist-stat-pill rd">{occupiedSet.size} Sitting</span>
        </div>
      </div>

      <SeatMap
        liveOnly={true}
        clickable={false}
        mine={mySeat}
      />
    </div>
  );
}

