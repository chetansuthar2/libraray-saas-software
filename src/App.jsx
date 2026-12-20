import React, { useEffect, useState } from 'react';
import { LibraryProvider, useLibrary } from './context/LibraryContext';
import { LoginPage } from './components/auth/LoginPage';
import { Sidebar } from './components/layout/Sidebar';
import { TopBar } from './components/layout/TopBar';
import { Modal } from './components/common/Modal';
import { Toast } from './components/common/Toast';
import { SuperAdminModals } from './components/superadmin/SuperAdminModals';

import { SuperAdminDashView } from './components/superadmin/SuperAdminDashView';
import { SuperAdminLibsView } from './components/superadmin/SuperAdminLibsView';
import { SuperAdminRenewalsView } from './components/superadmin/SuperAdminRenewalsView';
import { SuperAdminPlansView } from './components/superadmin/SuperAdminPlansView';
import { SuperAdminBillingView } from './components/superadmin/SuperAdminBillingView';
import { SuperAdminSettingsView } from './components/superadmin/SuperAdminSettingsView';

import { DashboardView } from './components/admin/DashboardView';
import { StudentsView } from './components/admin/StudentsView';
import { StudentProfileView } from './components/admin/StudentProfileView';
import { SeatsView } from './components/admin/SeatsView';
import { AttendanceView } from './components/admin/AttendanceView';
import { WalkInView } from './components/admin/WalkInView';
import { PlansView } from './components/admin/PlansView';
import { RevenueView } from './components/admin/RevenueView';
import { ComplaintsView } from './components/admin/ComplaintsView';
import { EnquiryView } from './components/admin/EnquiryView';
import { NotificationsView } from './components/admin/NotificationsView';
import { BackupView } from './components/admin/BackupView';
import { SettingsView } from './components/admin/SettingsView';
import { AdminProfileView } from './components/admin/AdminProfileView';

import { StudentHomeView } from './components/student/StudentHomeView';
import { ScannerView } from './components/student/ScannerView';
import { StudentSeatsView } from './components/student/StudentSeatsView';
import { HistoryView } from './components/student/HistoryView';
import { PaymentsView } from './components/student/PaymentsView';
import { ExtrasView } from './components/student/ExtrasView';
import { HelpView } from './components/student/HelpView';
import { StudentMobileDock } from './components/student/StudentMobileDock';
import { QrScanActionModal } from './components/student/QrScanActionModal';

const VIEWS = {
  sa_dash: SuperAdminDashView,
  sa_libs: SuperAdminLibsView,
  sa_renew: SuperAdminRenewalsView,
  sa_plans: SuperAdminPlansView,
  sa_rev: SuperAdminBillingView,
  sa_sett: SuperAdminSettingsView,
  dash: DashboardView,
  stu: StudentsView,
  stu_profile: StudentProfileView,
  seat: SeatsView,
  att: AttendanceView,
  walk: WalkInView,
  plan: PlansView,
  rev: RevenueView,
  comp: ComplaintsView,
  enq: EnquiryView,
  notif: NotificationsView,
  backup: BackupView,
  sett: SettingsView,
  profile: AdminProfileView,
  home: StudentHomeView,
  scan: ScannerView,
  sseat: StudentSeatsView,
  hist: HistoryView,
  pay: PaymentsView,
  extra: ExtrasView,
  help: HelpView,
};

function LibraryShell() {
  const { state, view, activeTenant, exitImpersonation } = useLibrary();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Lock page scroll while mobile drawer is open
  useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileMenuOpen]);

  // Close mobile drawer when switching pages or logging out
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [view, state.sess]);

  if (!state.sess) {
    return (
      <>
        <LoginPage />
        <Modal />
        <Toast />
      </>
    );
  }

  const role = state.sess.role;
  const fallbackView = role === 'superadmin' ? 'sa_dash' : role === 'admin' ? 'dash' : 'home';
  const ActiveView = VIEWS[view] || VIEWS[fallbackView];

  return (
    <>
      <div id="shell">
        <Sidebar
          mobileOpen={mobileMenuOpen}
          onClose={() => setMobileMenuOpen(false)}
        />
        {mobileMenuOpen && (
          <div
            className="mob-backdrop"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
        )}
        <div className={`main ${role === 'student' ? 'has-stu-dock' : ''}`}>
          {state.sess.impersonating && activeTenant && (
            <div className="saas-imp-bar">
              <span>
                Viewing <b>{activeTenant.name}</b> as Main Admin (support mode)
              </span>
              <button
                type="button"
                className="b s sm"
                onClick={exitImpersonation}
              >
                ← Back to Super Admin
              </button>
            </div>
          )}
          <TopBar onOpenMenu={() => setMobileMenuOpen(true)} />
          <div id="app">
            <ActiveView />
          </div>
        </div>
      </div>
      {role === 'student' && <StudentMobileDock />}
      {role === 'student' && <QrScanActionModal />}
      <Modal />
      <SuperAdminModals />
      <Toast />
    </>
  );
}

export default function App() {
  return (
    <LibraryProvider>
      <LibraryShell />
    </LibraryProvider>
  );
}

