# Library ERP — Study Hall & Membership Suite

A modern, component-based React SaaS web application for managing study halls and reading room libraries — featuring dynamic row/column seat QR generation, live QR camera check-in/out, membership plans & facilities, GST-ready PDF receipts, Excel revenue exports, enquiry follow-ups, automated expiry reminder rules, and a dedicated student portal.

---

## Features

### Admin Portal
- **Dashboard (`DashboardView`)**
  - Actionable KPI summary cards: monthly revenue, active/expired student counts, real-time empty seats, and open complaints.
  - 6-month revenue curve chart (`RevenueAreaChart`), daily operations overview (`QR Check-ins`, `1-Day Passes`, `Unread Expiry Alerts`, `Support Tickets`), and a ±2-day renewal watchlist.
- **Revenue (`RevenueView`)**
  - Month-by-month revenue breakdown, payment mode split (`Cash` / `UPI`), plan-wise earnings, and one-click `.xlsx` Excel export (`exportExcel.js`).
- **Students & Student Profile (`StudentsView`, `StudentProfileView`)**
  - Clean paginated student directory (`5 per page`) with Active / Expired banner filters, full Aadhaar/ID proof display, Full-Day / Half-Day (Morning / Night) time slots, and add-on facility badges.
  - Modal student registration (`RegisterStudentModal`) without fixed seat pre-assignment.
  - Full-page student profile with membership progress, portal credentials, direct **Send Login Info (WhatsApp)**, **+ Add Facility** modal, **Renew Plan**, styled **GST-inclusive A4 PDF Receipts** (`receiptPdf.js`), and native device **Share** (`navigator.share` with PDF attachment where supported).
- **Attendance (`AttendanceView`)**
  - Live presence tracker (`Inside now`) with quick `Check out` action and a searchable, date-filterable, paginated `Attendance log` showing each student's shift.
- **Seats & QR Generator (`SeatsView`, `seatQrPdf.js`)**
  - Modal configuration (`+ Configure Seats`) to create custom **Rows (A–Z) × Columns** layouts (up to 250 seats).
  - Multi-page **A4 PDF export (`Download All QRs PDF`)** formatted at **4 QR stickers per row / 5 rows (20 QRs) per page** with zero overlap, plus individual PNG download and payload copy.
- **Plans (`PlansView`)**
  - Create and delete **Seat Memberships** (`Monthly`, `3 Months`, `6 Months`, `Yearly`, `1 Day`, `Custom`) with Full Day / Half Day (Morning / Night) slots and **Facility Add-ons** (e.g., Lockers, AC Cabins, one-time or recurring).
- **1-Day Pass (`WalkInView`)**
  - Live view-only sitting map (`liveOnly`) showing occupied vs empty seats right now, paired with a plan-based 1-day pass desk (no student account/password creation required) and daily visitor log.
- **Enquiry (`EnquiryView`)**
  - Automatic follow-up list for **Expired · Not Renewed** students and **Expiring Soon** members, plus manual **`+ Add Enquiry`** tracking.
  - Direct **`Call`**, **`WhatsApp`**, **`Profile →`**, and safe **`Delete Student`** (removes all student data across students, attendance, payments, complaints, and notifications).
- **Complaints (`ComplaintsView`)**
  - Split-pane ticket inbox with WhatsApp-style replies, status resolution, and automatic cleanup of resolved tickets **2 days** after resolution.
- **Notifications & Settings (`NotificationsView`, `SettingsView`)**
  - Configurable reminder rules (`Before expiry`, `On expiry day`, `After expiry`) targeting **Student Reminders** (e.g. 3 days before, expiry day, 1–2 days after) or **Admin Alerts** (e.g. 1 day before, expiry day, 1 day after).
  - Dedicated Admin Notifications feed + interactive TopBar Bell with unread counts.

### Student Portal
- **My Account (`StudentHomeView`)**: Membership countdown ring, active unread plan reminders banner, monthly attendance stats, and add-on extras.
- **Scan (`ScannerView`)**: Live camera QR scanner (`jsQR`) + image upload/fallback to scan any seat QR code at the hall for Entry & Exit.
- **Seat Chart (`StudentSeatsView`)**, **Attendance (`HistoryView`)**, **Payments (`PaymentsView`)**, **Extras (`ExtrasView`)**, and **Help (`HelpView`)**.

### UI & Experience
- **Light & Dark Theme**: Pill-style theme switcher in the header, persisted in `localStorage`.
- **Responsive Layout**: Desktop sidebar navigation (with footer `Log out`) and mobile bottom navigation bar.

---

## Tech Stack

- **Frontend**: React `^19.0.0`, Vite `^6.0.0`
- **QR Generation & Scanning**: `qrcode` (`^1.5.4`), `jsqr` (`^1.4.0`)
- **PDF Generation**: `jspdf` (`^4.2.1`) for A4 GST receipts & A4 multi-page seat QR sheets
- **Excel Export**: `xlsx` (`^0.18.5`)
- **State Persistence**: Browser `localStorage` (`lib3` for app data, `lib3_theme` for theme preference)

---

## Project Structure

```text
libraone-v2/
├── index.html
├── package.json
├── vite.config.js
└── src/
    ├── App.jsx
    ├── main.jsx
    ├── context/
    │   └── LibraryContext.jsx
    ├── styles/
    │   └── index.css
    ├── utils/
    │   ├── exportExcel.js
    │   ├── library.js
    │   ├── receiptPdf.js
    │   └── seatQrPdf.js
    └── components/
        ├── auth/
        │   └── LoginPage.jsx
        ├── layout/
        │   ├── Sidebar.jsx
        │   └── TopBar.jsx
        ├── common/
        │   ├── Avatar.jsx
        │   ├── Icons.jsx
        │   ├── Modal.jsx
        │   ├── QrCode.jsx
        │   ├── RingChart.jsx
        │   ├── SeatMap.jsx
        │   └── Toast.jsx
        ├── admin/
        │   ├── AttendanceView.jsx
        │   ├── ComplaintsView.jsx
        │   ├── DashboardView.jsx
        │   ├── EnquiryView.jsx
        │   ├── NotificationsView.jsx
        │   ├── PlansView.jsx
        │   ├── RevenueView.jsx
        │   ├── SeatsView.jsx
        │   ├── SettingsView.jsx
        │   ├── StudentProfileView.jsx
        │   ├── StudentsView.jsx
        │   └── WalkInView.jsx
        └── student/
            ├── ExtrasView.jsx
            ├── HelpView.jsx
            ├── HistoryView.jsx
            ├── PaymentsView.jsx
            ├── ScannerView.jsx
            ├── StudentHomeView.jsx
            └── StudentSeatsView.jsx
```

---

## Getting Started

### Prerequisites
- Node.js (v18+ recommended) and npm

### Installation & Development
```bash
npm install
npm run dev
```

### Production Build & Preview
```bash
npm run build
npm run preview
```

---

## Demo Credentials

The login screen includes one-click demo sign-in buttons, or you can enter these seeded credentials:

- **Admin**: Username `admin` / Password `admin123`
- **Student**: Student ID `LIB1002` (or mobile `9800000002`) / Password `pass123`
