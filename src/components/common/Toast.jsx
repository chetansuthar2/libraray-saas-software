import React from 'react';
import { useLibrary } from '../../context/LibraryContext';

export function Toast() {
  const { toastMsg } = useLibrary();
  if (!toastMsg) return null;
  return <div id="tt">{toastMsg}</div>;
}

