import React, { useMemo, useState } from 'react';
import { useLibrary } from '../../context/LibraryContext';
import { diffDays, getPlan, getStatus, remUrl } from '../../utils/library';
import { Avatar } from '../common/Avatar';
import { PhoneIcon, SearchIcon, TrashIcon } from '../common/Icons';

const PAGE_SIZE = 6;

export function EnquiryView() {
  const {
    state,
    activeTenant,
    openEnquiryModal,
    deleteEnquiry,
    deleteStudent,
    openProfileModal,
  } = useLibrary();

  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [confirmKey, setConfirmKey] = useState('');

  const followUpItems = useMemo(() => {
    const expiredStudents = [];
    const expiringStudents = [];

    state.students.forEach((s) => {
      const d = diffDays(s.end);
      const p = getPlan(state.plans, s.plan) || { name: 'Membership' };
      const st = getStatus(s);

      if (d < 0) {
        const ago = Math.abs(d);
        expiredStudents.push({
          key: `stu-${s.id}`,
          kind: 'expired',
          student: s,
          name: s.name,
          phone: s.phone,
          planLabel: `${s.uid} · ${p.name}`,
          dateValue: s.end,
          badgeText: `Expired ${ago}d ago · Not Renewed`,
          badgeCls: 'rd',
          waHref: `https://wa.me/91${s.phone}?text=${encodeURIComponent(
            `Hi ${s.name}, your library plan (${p.name}) expired on ${s.end} and has not been renewed yet. Please renew to continue using the library.`
          )}`,
          sortOrder: d,
        });
      } else if (d <= 7) {
        expiringStudents.push({
          key: `stu-${s.id}`,
          kind: 'expiring',
          student: s,
          name: s.name,
          phone: s.phone,
          planLabel: `${s.uid} · ${p.name}`,
          dateValue: s.end,
          badgeText: st[0],
          badgeCls: st[1],
          waHref: remUrl(s, p),
          sortOrder: d,
        });
      }
    });

    expiredStudents.sort((a, b) => b.sortOrder - a.sortOrder);
    expiringStudents.sort((a, b) => a.sortOrder - b.sortOrder);

    const manualItems = (state.enquiries || []).map((e) => ({
      key: `enq-${e.id}`,
      kind: 'lead',
      enquiryId: e.id,
      name: e.name,
      phone: e.phone,
      planLabel: e.interest + (e.note ? ` · ${e.note}` : ''),
      dateValue: e.date,
      badgeText: 'New Follow Up',
      badgeCls: 'gn',
      waHref: `https://wa.me/91${e.phone}?text=${encodeURIComponent(
        `Hi ${e.name}, thank you for enquiring about ${activeTenant?.name || 'our library'} (${e.interest}). Let us know when you would like to visit and join!`
      )}`,
      sortOrder: 999,
    }));

    return [...expiredStudents, ...expiringStudents, ...manualItems];
  }, [state.students, state.plans, state.enquiries, activeTenant]);

  const qLower = query.trim().toLowerCase();
  const filtered = useMemo(() => {
    return followUpItems.filter((item) => {
      const searchStr = `${item.name} ${item.phone} ${item.planLabel} ${item.badgeText}`.toLowerCase();
      return !qLower || searchStr.includes(qLower);
    });
  }, [followUpItems, qLower]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const pagedItems = filtered.slice(startIdx, startIdx + PAGE_SIZE);

  return (
    <>
      <div className="bar2 enq-toolbar" style={{ justifyContent: 'space-between' }}>
        <div className="srch enq-srch" style={{ flex: '1 1 260px', maxWidth: '400px' }}>
          <SearchIcon />
          <input
            placeholder="Search student name or mobile..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
          />
        </div>

        <button type="button" className="b enq-add-btn" onClick={openEnquiryModal}>
          + Add Follow Up
        </button>
      </div>

      <div className="card stu-list-card">
        {/* Desktop Table */}
        <div className="tw enq-desk-only">
          <table className="stu-table">
            <thead>
              <tr>
                <th>Student / Lead</th>
                <th>Mobile</th>
                <th>Status</th>
                <th>Contact</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {pagedItems.length > 0 ? (
                pagedItems.map((item) => {
                  const avatarPerson = item.student || {
                    id: item.enquiryId || 9,
                    name: item.name,
                  };
                  const isConfirming = confirmKey === item.key;

                  return (
                    <tr key={item.key}>
                      <td>
                        <div className="row" style={{ flexWrap: 'nowrap', gap: '12px' }}>
                          <Avatar person={avatarPerson} />
                          <div style={{ minWidth: 0 }}>
                            <b style={{ display: 'block', fontSize: '14px' }}>
                              {item.name}
                            </b>
                            <small className="mu">{item.planLabel}</small>
                          </div>
                        </div>
                      </td>

                      <td>
                        <b style={{ fontVariantNumeric: 'tabular-nums' }}>{item.phone}</b>
                      </td>

                      <td>
                        <div className="row" style={{ gap: '8px', flexWrap: 'nowrap' }}>
                          <span className={`tag ${item.badgeCls}`}>{item.badgeText}</span>
                          <small className="mu" style={{ fontWeight: 600 }}>
                            {item.dateValue}
                          </small>
                        </div>
                      </td>

                      <td>
                        <div className="row" style={{ gap: '8px', flexWrap: 'nowrap' }}>
                          <a
                            className="b s sm enq-call-btn"
                            href={`tel:${item.phone}`}
                            title={`Call ${item.phone}`}
                          >
                            <PhoneIcon /> Call
                          </a>
                          <a
                            className="b s sm enq-wa-btn"
                            target="_blank"
                            rel="noreferrer"
                            href={item.waHref}
                            title={`WhatsApp ${item.name}`}
                          >
                            WhatsApp
                          </a>
                        </div>
                      </td>

                      <td>
                        {isConfirming ? (
                          <div
                            className="row"
                            style={{ gap: '6px', justifyContent: 'flex-end', flexWrap: 'nowrap' }}
                          >
                            <button
                              type="button"
                              className="b sm danger-btn"
                              onClick={() => {
                                if (item.student) deleteStudent(item.student.id);
                                else deleteEnquiry(item.enquiryId);
                                setConfirmKey('');
                              }}
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              className="b s sm"
                              onClick={() => setConfirmKey('')}
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div
                            className="row"
                            style={{ gap: '8px', justifyContent: 'flex-end', flexWrap: 'nowrap' }}
                          >
                            {item.student && (
                              <button
                                type="button"
                                className="b s sm"
                                onClick={() => openProfileModal(item.student.id)}
                              >
                                Profile →
                              </button>
                            )}
                            <button
                              type="button"
                              className="plan-del-btn"
                              title={
                                item.student
                                  ? 'Delete student and all records'
                                  : 'Delete follow up'
                              }
                              onClick={() => setConfirmKey(item.key)}
                            >
                              <TrashIcon />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={5} className="empty">
                    No pending follow ups or unrenewed expired plans right now.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile App-Style Follow Up Cards */}
        <div className="enq-mob-cards">
          {pagedItems.length > 0 ? (
            pagedItems.map((item) => {
              const avatarPerson = item.student || {
                id: item.enquiryId || 9,
                name: item.name,
              };
              const isConfirming = confirmKey === item.key;

              return (
                <div className="stu-mcard enq-mcard" key={`m-${item.key}`}>
                  <div className="stu-mcard-top">
                    <div className="row" style={{ flexWrap: 'nowrap', gap: '10px', minWidth: 0 }}>
                      <Avatar person={avatarPerson} />
                      <div style={{ minWidth: 0 }}>
                        <b className="stu-mcard-name">{item.name}</b>
                        <small className="mu stu-mcard-meta">{item.planLabel}</small>
                      </div>
                    </div>
                    <span className={`tag ${item.badgeCls}`} style={{ flexShrink: 0, fontSize: '10.5px' }}>
                      {item.badgeText}
                    </span>
                  </div>

                  <div className="enq-mcard-meta">
                    <span className="enq-mcard-phone">
                      <PhoneIcon />
                      <b>{item.phone}</b>
                    </span>
                    <small className="mu">{item.dateValue}</small>
                  </div>

                  <div className="enq-mcard-actions">
                    <a
                      className="b s sm enq-call-btn enq-act-grow"
                      href={`tel:${item.phone}`}
                      title={`Call ${item.phone}`}
                    >
                      <PhoneIcon /> Call
                    </a>
                    <a
                      className="b s sm enq-wa-btn enq-act-grow"
                      target="_blank"
                      rel="noreferrer"
                      href={item.waHref}
                      title={`WhatsApp ${item.name}`}
                    >
                      WhatsApp
                    </a>
                    {isConfirming ? (
                      <>
                        <button
                          type="button"
                          className="b sm danger-btn"
                          onClick={() => {
                            if (item.student) deleteStudent(item.student.id);
                            else deleteEnquiry(item.enquiryId);
                            setConfirmKey('');
                          }}
                        >
                          Del
                        </button>
                        <button
                          type="button"
                          className="b s sm"
                          onClick={() => setConfirmKey('')}
                        >
                          No
                        </button>
                      </>
                    ) : (
                      <>
                        {item.student && (
                          <button
                            type="button"
                            className="b s sm"
                            onClick={() => openProfileModal(item.student.id)}
                          >
                            Profile
                          </button>
                        )}
                        <button
                          type="button"
                          className="plan-del-btn"
                          style={{ width: '34px', height: '34px', flexShrink: 0 }}
                          title={
                            item.student
                              ? 'Delete student and all records'
                              : 'Delete follow up'
                          }
                          onClick={() => setConfirmKey(item.key)}
                        >
                          <TrashIcon />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          ) : (
            <div className="empty" style={{ textAlign: 'center', padding: '24px 0' }}>
              No pending follow ups or unrenewed expired plans right now.
            </div>
          )}
        </div>

        {filtered.length > PAGE_SIZE && (
          <div className="pager">
            <span className="pager-info">
              Showing {startIdx + 1}–{Math.min(startIdx + PAGE_SIZE, filtered.length)} of{' '}
              {filtered.length}
            </span>
            <div className="pager-btns">
              <button
                type="button"
                className="b s sm"
                disabled={safePage === 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                ← Prev
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
                <button
                  type="button"
                  key={n}
                  className={`pager-num ${n === safePage ? 'on' : ''}`}
                  onClick={() => setPage(n)}
                >
                  {n}
                </button>
              ))}
              <button
                type="button"
                className="b s sm"
                disabled={safePage === totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next →
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
