import React from 'react';
import { useLibrary } from '../../context/LibraryContext';
import { formatDuration, inr, isAddonActive } from '../../utils/library';

export function ExtrasView() {
  const { state, currentStudent: s, giveAddon } = useLibrary();
  if (!s) return null;

  const facilities = state.plans.filter((p) => p.type === 'facility');

  return (
    <>
      <div className="cols">
        {facilities.map((p) => {
          const existing = s.addons.find((x) => x.plan === p.id);
          const addon = existing && isAddonActive(existing) ? existing : null;
          const expiredAddon = existing && !isAddonActive(existing) ? existing : null;
          const isOneTime = !p.days || p.days <= 0;

          return (
            <div className="card" key={p.id}>
              <h2>{p.name}</h2>
              {p.description && (
                <p style={{ color: 'var(--mu)', margin: '-6px 0 10px', fontSize: '13px' }}>
                  {p.description}
                </p>
              )}
              <div
                className="num"
                style={{ font: '700 30px Fraunces,serif' }}
              >
                {inr(p.price)}
                <small
                  style={{
                    font: "500 13px 'Plus Jakarta Sans'",
                    color: 'var(--mu)',
                  }}
                >
                  {' '}
                  / {formatDuration(p.days)}
                </small>
              </div>
              {addon && (
                <div className="al gn" style={{ marginTop: '10px' }}>
                  Active{addon.unit ? `, unit #${addon.unit}` : ''}{' '}
                  {addon.oneTime || !addon.end ? '(No expiry)' : `till ${addon.end}`}
                </div>
              )}
              {expiredAddon && (
                <div className="al rd" style={{ marginTop: '10px' }}>
                  Expired{expiredAddon.unit ? ` (unit #${expiredAddon.unit})` : ''} on{' '}
                  {expiredAddon.end}
                </div>
              )}
              <button
                type="button"
                className="b"
                style={{ marginTop: '12px' }}
                disabled={isOneTime && Boolean(addon)}
                onClick={() => giveAddon(s.id, p.id, 'UPI')}
              >
                {isOneTime && addon
                  ? 'Active (One-time)'
                  : addon
                  ? 'Extend with UPI'
                  : 'Buy with UPI'}
              </button>
            </div>
          );
        })}
      </div>
      <p style={{ color: 'var(--mu)' }}>
        In this demo the UPI payment is simulated. Your receipt appears right
        after buying.
      </p>
    </>
  );
}
