import React from 'react';
import { useLibrary } from '../../context/LibraryContext';
import { NavIcon } from '../common/Icons';

function HomeHouseIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 10.5L12 3l9 7.5" />
      <path d="M5 9.5V19a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9.5" />
      <path d="M9.5 21v-6a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v6" />
    </svg>
  );
}

function SeatChairIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 11V6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v5" />
      <path d="M3 12a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-3Z" />
      <path d="M6 16v4M18 16v4" />
    </svg>
  );
}

export function StudentMobileDock() {
  const { state, view, setView, currentStudent } = useLibrary();
  if (state.sess?.role !== 'student' || !currentStudent) return null;

  const isInside = state.att.some((x) => x.sid === currentStudent.id && !x.out);

  const openScanner = () => {
    try {
      sessionStorage.setItem('lib_autostart_scan', '1');
    } catch {
      // ignore storage errors
    }
    setView('scan');
  };

  return (
    <nav className="stu-mob-dock" aria-label="Student quick navigation">
      <button
        type="button"
        className={`stu-dock-item ${view === 'home' ? 'on' : ''}`}
        onClick={() => setView('home')}
      >
        <HomeHouseIcon />
        <span>Home</span>
      </button>

      <button
        type="button"
        className={`stu-dock-item ${view === 'sseat' ? 'on' : ''}`}
        onClick={() => setView('sseat')}
      >
        <SeatChairIcon />
        <span>Seats</span>
      </button>

      <div className="stu-dock-scan-slot">
        <button
          type="button"
          className={`stu-dock-scan ${isInside ? 'is-inside' : ''} ${view === 'scan' ? 'active' : ''}`}
          onClick={openScanner}
          aria-label={isInside ? 'Scan QR to switch or exit' : 'Scan Seat QR'}
        >
          <span className="stu-dock-scan-pulse" aria-hidden="true" />
          <NavIcon name="scan" />
        </button>
        <span className="stu-dock-scan-lbl">{isInside ? 'Exit / Swap' : 'Scan'}</span>
      </div>

      <button
        type="button"
        className={`stu-dock-item ${view === 'hist' ? 'on' : ''}`}
        onClick={() => setView('hist')}
      >
        <NavIcon name="clock" />
        <span>History</span>
      </button>

      <button
        type="button"
        className={`stu-dock-item ${view === 'help' ? 'on' : ''}`}
        onClick={() => setView('help')}
      >
        <NavIcon name="msg" />
        <span>Help</span>
      </button>
    </nav>
  );
}
