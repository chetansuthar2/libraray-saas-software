import React from 'react';
import { useLibrary } from '../../context/LibraryContext';
import { inr } from '../../utils/library';

export function PaymentsView() {
  const { state, currentStudent: s, openReceipt } = useLibrary();
  if (!s) return null;

  const records = state.pays.filter((p) => p.sid === s.id).slice().reverse();
  const total = records.reduce((a, p) => a + p.amt, 0);

  return (
    <div className="card">
      <div
        className="row"
        style={{ justifyContent: 'space-between', marginBottom: '8px' }}
      >
        <h2 style={{ margin: 0 }}>Transactions ({records.length})</h2>
        <span>
          Total paid{' '}
          <b style={{ font: '700 22px Fraunces,serif' }}>{inr(total)}</b>
        </span>
      </div>

      <div className="tw">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>For</th>
              <th>Amount</th>
              <th>Mode</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {records.length > 0 ? (
              records.map((p) => (
                <tr key={p.id}>
                  <td>{p.date}</td>
                  <td>{p.plan}</td>
                  <td>
                    <b>{inr(p.amt)}</b>
                  </td>
                  <td>{p.mode}</td>
                  <td>
                    <button
                      type="button"
                      className="b s sm"
                      onClick={() => openReceipt(p.id)}
                    >
                      Receipt
                    </button>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={5}>No payments yet.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

