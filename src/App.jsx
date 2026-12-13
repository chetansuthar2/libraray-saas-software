import React from 'react';
import { LibraryProvider, useLibrary } from './context/LibraryContext';
import { LoginPage } from './components/auth/LoginPage';
import { Sidebar } from './components/layout/Sidebar';
import { TopBar } from './components/layout/TopBar';
import { Modal } from './components/common/Modal';
import { Toast } from './components/common/Toast';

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
import { SettingsView } from './components/admin/SettingsView';

import { StudentHomeView } from './components/student/StudentHomeView';
import { ScannerView } from './components/student/ScannerView';
import { StudentSeatsView } from './components/student/StudentSeatsView';
import { HistoryView } from './components/student/HistoryView';
import { PaymentsView } from './components/student/PaymentsView';
import { ExtrasView } from './components/student/ExtrasView';
import { HelpView } from './components/student/HelpView';

const VIEWS = {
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
  sett: SettingsView,
  home: StudentHomeView,
  scan: ScannerView,
  sseat: StudentSeatsView,
  hist: HistoryView,
  pay: PaymentsView,
  extra: ExtrasView,
  help: HelpView,
};

function LibraryShell() {
  const { state, view } = useLibrary();

  if (!state.sess) {
    return (
      <>
        <LoginPage />
        <Modal />
        <Toast />
      </>
    );
  }

  const isAdmin = state.sess.role === 'admin';
  const fallbackView = isAdmin ? 'dash' : 'home';
  const ActiveView = VIEWS[view] || VIEWS[fallbackView];

  return (
    <>
      <div id="shell">
        <Sidebar />
        <div className="main">
          <TopBar />
          <div id="app">
            <ActiveView />
          </div>
        </div>
      </div>
      <Modal />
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

