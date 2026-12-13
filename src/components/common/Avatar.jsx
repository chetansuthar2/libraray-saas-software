import React from 'react';
import { ini } from '../../utils/library';

export function Avatar({ person, large = false }) {
  const hue = (person.id * 53) % 360;
  return (
    <span
      className={`av${large ? ' l' : ''}`}
      style={{ background: `hsl(${hue} 45% 40%)` }}
    >
      {ini(person.name)}
    </span>
  );
}

