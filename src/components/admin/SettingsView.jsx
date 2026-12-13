import React, { useState } from 'react';
import { useLibrary } from '../../context/LibraryContext';
import { formatRuleTimingLabel } from '../../utils/library';
import { BellIcon, NavIcon, TrashIcon } from '../common/Icons';

export function SettingsView() {
  const {
    state,
    openRuleModal,
    toggleReminderRule,
    deleteReminderRule,
  } = useLibrary();

  const [filter, setFilter] = useState('all');

  const rules = state.reminderRules || [];
  const activeCount = rules.filter((r) => r.enabled).length;
  const studentRules = rules.filter((r) => r.target === 'student');
  const adminRules = rules.filter((r) => r.target === 'admin');

  const filteredRules =
    filter === 'all'
      ? rules
      : rules.filter((r) => r.target === filter);

  return (
    <>
      <div className="att-kpis">
        <div className="att-stat-card">
          <div className="att-stat-ic gn">
            <NavIcon name="settings" />
          </div>
          <div className="att-stat-body">
            <span>Active rules</span>
            <b>
              {activeCount}{' '}
              <small className="att-cap">/ {rules.length}</small>
            </b>
            <small>Auto-run daily on plan expiry dates</small>
          </div>
        </div>

        <div className="att-stat-card">
          <div className="att-stat-ic ac">
            <NavIcon name="stu" />
          </div>
          <div className="att-stat-body">
            <span>Student reminder rules</span>
            <b>{studentRules.length}</b>
            <small>3d before, expiry day &amp; up to 2d after</small>
          </div>
        </div>

        <div className="att-stat-card">
          <div className="att-stat-ic nv">
            <BellIcon />
          </div>
          <div className="att-stat-body">
            <span>Admin alert rules</span>
            <b>{adminRules.length}</b>
            <small>1d before, expiry day &amp; 1d after</small>
          </div>
        </div>
      </div>

      <div className="bar2" style={{ justifyContent: 'space-between' }}>
        <div className="chips">
          <button
            type="button"
            className={`fc ${filter === 'all' ? 'on' : ''}`}
            onClick={() => setFilter('all')}
          >
            All rules <b>{rules.length}</b>
          </button>
          <button
            type="button"
            className={`fc ${filter === 'student' ? 'on' : ''}`}
            onClick={() => setFilter('student')}
          >
            Student Reminders <b>{studentRules.length}</b>
          </button>
          <button
            type="button"
            className={`fc ${filter === 'admin' ? 'on' : ''}`}
            onClick={() => setFilter('admin')}
          >
            Admin Notifications <b>{adminRules.length}</b>
          </button>
        </div>

        <button type="button" className="b" onClick={openRuleModal}>
          + Add Rule
        </button>
      </div>

      <div className="card">
        <div className="card-head">
          <div>
            <h2>Expiry Reminder &amp; Notification Rules</h2>
            <div className="att-sub">
              Rules automatically trigger notifications to students and admin when memberships approach or pass expiry
            </div>
          </div>
          <span className="count-pill">{filteredRules.length} rules</span>
        </div>

        {filteredRules.length > 0 ? (
          <div className="rule-grid">
            {filteredRules.map((rule) => (
              <div
                key={rule.id}
                className={`rule-card ${rule.enabled ? '' : 'paused'}`}
              >
                <div className="rule-card-top">
                  <div className="row" style={{ gap: '8px' }}>
                    <span
                      className={`tag ${rule.target === 'admin' ? 'am' : 'gn'}`}
                    >
                      {rule.target === 'admin' ? 'Admin Alert' : 'Student Reminder'}
                    </span>
                    <span className="stu-slot-pill">
                      {formatRuleTimingLabel(rule)}
                    </span>
                  </div>

                  <div className="row" style={{ gap: '8px' }}>
                    <label
                      className="rule-switch"
                      title={rule.enabled ? 'Disable rule' : 'Enable rule'}
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(rule.enabled)}
                        onChange={() => toggleReminderRule(rule.id)}
                      />
                      <span className="rule-slider" />
                    </label>
                    <button
                      type="button"
                      className="plan-del-btn"
                      title="Delete rule"
                      onClick={() => deleteReminderRule(rule.id)}
                    >
                      <TrashIcon />
                    </button>
                  </div>
                </div>

                <b className="rule-title">{rule.title}</b>
                <p className="rule-msg">{rule.message}</p>
              </div>
            ))}
          </div>
        ) : (
          <div className="empty">No rules in this category yet. Click + Add Rule to create one.</div>
        )}
      </div>
    </>
  );
}
