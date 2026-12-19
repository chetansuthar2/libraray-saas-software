import React from 'react';
import { useLibrary } from '../../context/LibraryContext';
import { inr } from '../../utils/library';
import { TrashIcon } from '../common/Icons';

export function SuperAdminPlansView() {
  const { saasRegistry, openSaasModal, deleteSaasPlan } = useLibrary();

  return (
    <>
      <div className="saas-toolbar">
        <div>
          <h2 style={{ margin: 0, fontSize: '18px' }}>Subscription Plans You Sell</h2>
          <small className="mu">
            Configure monthly pricing, seat limits, and student caps for client libraries.
          </small>
        </div>
        <button
          type="button"
          className="b"
          onClick={() => openSaasModal({ type: 'addSaasPlan' })}
        >
          + Add SaaS Plan
        </button>
      </div>

      <div className="saas-plan-grid">
        {(saasRegistry.saasPlans || []).map((plan) => {
          const subscribers = (saasRegistry.tenants || []).filter(
            (t) => t.planId === plan.id
          ).length;

          return (
            <div key={plan.id} className="card saas-plan-card">
              <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'nowrap', gap: '10px' }}>
                <div style={{ minWidth: 0 }}>
                  <h3 style={{ margin: 0, fontSize: '20px' }}>{plan.name}</h3>
                  <small className="mu">{plan.tagline || 'Library SaaS subscription'}</small>
                </div>
                <span className="tag gn" style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>
                  {subscribers} {subscribers === 1 ? 'library' : 'libraries'}
                </span>
              </div>

              <div className="saas-plan-price">
                {plan.isCustom || plan.id === 'custom' ? (
                  <>
                    <b>Custom</b>
                    <span>/ per library</span>
                  </>
                ) : (
                  <>
                    <b>{inr(plan.price)}</b>
                    <span>/ {plan.days} days</span>
                  </>
                )}
              </div>

              <div className="saas-plan-limits">
                <div>
                  <span>Seats</span>
                  <b>{plan.isCustom || plan.id === 'custom' ? 'Any' : plan.maxSeats}</b>
                </div>
                <div>
                  <span>Students</span>
                  <b>{plan.isCustom || plan.id === 'custom' ? 'Any' : plan.maxStudents}</b>
                </div>
                <div>
                  <span>Duration</span>
                  <b>{plan.isCustom || plan.id === 'custom' ? 'Flexible' : `${plan.days}d`}</b>
                </div>
              </div>

              <div className="row" style={{ justifyContent: 'space-between', marginTop: 'auto', paddingTop: '6px' }}>
                <button
                  type="button"
                  className="b s sm"
                  onClick={() => openSaasModal({ type: 'editSaasPlan', planId: plan.id })}
                >
                  Edit Plan
                </button>
                {!(plan.isCustom || plan.id === 'custom') && (
                  <button
                    type="button"
                    className="plan-del-btn"
                    title="Delete plan"
                    onClick={() => deleteSaasPlan(plan.id)}
                  >
                    <TrashIcon />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
