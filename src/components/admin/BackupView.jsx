import React, { useMemo, useState } from 'react';
import { useLibrary } from '../../context/LibraryContext';
import { today } from '../../utils/library';
import {
  computeBackupSnapshot,
  exportLibraryBackupExcel,
  makeBackupFileName,
} from '../../utils/exportExcel';
import { DownloadIcon } from '../common/Icons';

const SHEET_LABELS = [
  'Summary',
  'Students',
  'Payments',
  'Attendance',
  '1-Day Passes',
  'Plans & Facilities',
  'Follow Up',
  'Complaints',
];

function ExcelBadgeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <path d="M8 13h8M8 17h8M12 13v4" />
    </svg>
  );
}

function FileIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
    </svg>
  );
}

export function BackupView() {
  const { state, activeTenant, showToast } = useLibrary();

  const curToday = today();
  const curMonth = curToday.slice(0, 7);
  const curYear = curToday.slice(0, 4);

  const [mode, setMode] = useState('monthly'); // 'monthly' | 'yearly' | 'range'
  const [month, setMonth] = useState(curMonth);
  const [year, setYear] = useState(curYear);
  const [fromDate, setFromDate] = useState(`${curMonth}-01`);
  const [toDate, setToDate] = useState(curToday);
  const [includeAllStudents, setIncludeAllStudents] = useState(true);

  const availableYears = useMemo(() => {
    const years = new Set([Number(curYear), Number(curYear) - 1, Number(curYear) - 2]);
    (state.pays || []).forEach((p) => {
      const y = Number(String(p.date || '').slice(0, 4));
      if (y >= 2020) years.add(y);
    });
    (state.students || []).forEach((s) => {
      const y = Number(String(s.start || '').slice(0, 4));
      if (y >= 2020) years.add(y);
    });
    return [...years].sort((a, b) => b - a);
  }, [state.pays, state.students, curYear]);

  const isInvalidRange = mode === 'range' && fromDate && toDate && fromDate > toDate;

  const options = useMemo(
    () => ({ mode, month, year, fromDate, toDate, includeAllStudents }),
    [mode, month, year, fromDate, toDate, includeAllStudents]
  );

  const snapshot = useMemo(
    () => computeBackupSnapshot(state, options),
    [state, options]
  );

  const fileName = useMemo(
    () => makeBackupFileName(activeTenant, snapshot.bounds),
    [activeTenant, snapshot.bounds]
  );

  const handleDownload = () => {
    if (isInvalidRange) {
      showToast('From date cannot be after To date');
      return;
    }
    if (mode === 'range' && (!fromDate || !toDate)) {
      showToast('Select both From and To dates');
      return;
    }
    exportLibraryBackupExcel(state, activeTenant, options);
    showToast(`Backup downloaded: ${fileName}`);
  };

  return (
    <div className="bkp-wrap">
      <div className="card bkp-card">
        {/* Header */}
        <div className="bkp-head">
          <div className="bkp-icon">
            <ExcelBadgeIcon />
          </div>
          <div>
            <h2>Excel Backup</h2>
            <p>
              Export complete data of <b>{activeTenant?.name || 'your library'}</b> into one multi-sheet <code>.xlsx</code> workbook
            </p>
          </div>
        </div>

        {/* Segmented Period Toggle */}
        <div className="bkp-seg" role="tablist" aria-label="Backup period">
          {[
            ['monthly', 'Monthly'],
            ['yearly', 'Yearly'],
            ['range', 'Date Range'],
          ].map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={mode === k}
              className={mode === k ? 'on' : ''}
              onClick={() => setMode(k)}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Period Picker */}
        <div className="bkp-fields">
          {mode === 'monthly' && (
            <label className="bkp-field">
              <span>Select Month</span>
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
              />
            </label>
          )}

          {mode === 'yearly' && (
            <label className="bkp-field">
              <span>Select Year</span>
              <select value={year} onChange={(e) => setYear(e.target.value)}>
                {availableYears.map((y) => (
                  <option key={y} value={String(y)}>
                    {y} (Jan {y} – Dec {y})
                  </option>
                ))}
              </select>
            </label>
          )}

          {mode === 'range' && (
            <div className="bkp-range-grid">
              <label className="bkp-field">
                <span>From Date</span>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                />
              </label>
              <label className="bkp-field">
                <span>To Date</span>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                />
              </label>
            </div>
          )}

          <label className="bkp-toggle">
            <input
              type="checkbox"
              checked={includeAllStudents}
              onChange={(e) => setIncludeAllStudents(e.target.checked)}
            />
            <div>
              <strong>Include all students</strong>
              <small>Exports both active and expired student records</small>
            </div>
          </label>
        </div>

        {isInvalidRange && (
          <div className="tag rd" style={{ alignSelf: 'flex-start' }}>
            From Date cannot be later than To Date.
          </div>
        )}

        {/* Included Sheets Pills */}
        <div className="bkp-sheets">
          <span className="bkp-sheets-lbl">{SHEET_LABELS.length} sheets included</span>
          <div className="bkp-pills">
            {SHEET_LABELS.map((lbl) => (
              <span key={lbl} className="bkp-pill">
                {lbl}
              </span>
            ))}
          </div>
        </div>

        {/* File Preview + Download Button */}
        <div className="bkp-foot">
          <div className="bkp-file">
            <FileIcon />
            <span>{fileName}</span>
          </div>
          <button
            type="button"
            className="bkp-dl-btn"
            onClick={handleDownload}
            disabled={isInvalidRange}
          >
            <DownloadIcon />
            <span>Download Excel Backup</span>
          </button>
        </div>
      </div>
    </div>
  );
}
