import React from 'react';

export function RingChart({ daysLeft, totalDays }) {
  const r = 46;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, daysLeft / totalDays));

  return (
    <svg viewBox="0 0 110 110" width="128" height="128" style={{ flex: 'none' }}>
      <circle
        cx="55"
        cy="55"
        r={r}
        fill="none"
        stroke="rgba(255,255,255,.18)"
        strokeWidth="9"
      />
      <circle
        cx="55"
        cy="55"
        r={r}
        fill="none"
        stroke="#e3b04b"
        strokeWidth="9"
        strokeLinecap="round"
        strokeDasharray={`${c * p} ${c}`}
        transform="rotate(-90 55 55)"
      />
      <text
        x="55"
        y="56"
        textAnchor="middle"
        fill="#fff"
        fontFamily="Fraunces,serif"
        fontSize="30"
        fontWeight="700"
      >
        {Math.max(daysLeft, 0)}
      </text>
      <text x="55" y="74" textAnchor="middle" fill="#a9b9cf" fontSize="11">
        days left
      </text>
    </svg>
  );
}

