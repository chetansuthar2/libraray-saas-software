import React from 'react';

export function RingChart({ daysLeft, totalDays }) {
  const r = 45;
  const c = 2 * Math.PI * r;
  const safeTotal = Math.max(1, totalDays || 1);
  const clamped = Math.max(0, daysLeft);
  const p = Math.max(0, Math.min(1, clamped / safeTotal));
  const isUrgent = daysLeft <= 3;

  return (
    <svg
      className="ring-chart-svg"
      viewBox="0 0 116 116"
      width="124"
      height="124"
      style={{ flex: 'none', filter: 'drop-shadow(0 8px 20px rgba(0, 0, 0, 0.28))' }}
    >
      <defs>
        <linearGradient id="ringAccentGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={isUrgent ? '#fbbf24' : '#818cf8'} />
          <stop offset="100%" stopColor={isUrgent ? '#f59e0b' : '#38bdf8'} />
        </linearGradient>
      </defs>
      <circle
        cx="58"
        cy="58"
        r={r}
        fill="rgba(255,255,255,0.03)"
        stroke="rgba(255,255,255,0.12)"
        strokeWidth="9"
      />
      <circle
        cx="58"
        cy="58"
        r={r}
        fill="none"
        stroke="url(#ringAccentGrad)"
        strokeWidth="9"
        strokeLinecap="round"
        strokeDasharray={`${c * p} ${c}`}
        transform="rotate(-90 58 58)"
        style={{ transition: 'stroke-dasharray 0.5s ease' }}
      />
      <text
        x="58"
        y="57"
        textAnchor="middle"
        fill="#ffffff"
        fontFamily="Outfit, Plus Jakarta Sans, sans-serif"
        fontSize="30"
        fontWeight="700"
      >
        {clamped}
      </text>
      <text
        x="58"
        y="76"
        textAnchor="middle"
        fill="#a5b8d4"
        fontFamily="Plus Jakarta Sans, sans-serif"
        fontSize="11"
        fontWeight="600"
      >
        {clamped === 1 ? 'day left' : 'days left'}
      </text>
    </svg>
  );
}

