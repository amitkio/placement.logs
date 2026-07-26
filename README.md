# 🎓 placement.logs

A Progressive Web App for university students to track campus placement opportunities effortlessly.

Placement emails are automatically ingested from Gmail via Cloud Functions, parsed into structured data using Google Gemini, and delivered directly to a real-time dashboard with eligibility matching, status tracking, and push notifications.

---

## 📸 Preview

<p align="center">
  <img src="screenshots/dashboard.jpeg" alt="Dashboard Main View" width="300px" style="display: inline-block; margin: 0 8px;">
  <img src="screenshots/dashboard-extended.jpeg" alt="Placement Extended View" width="300px" style="display: inline-block; margin: 0 8px;">
</p>

---

## ✨ Features

### 🎓 Student Dashboard

- Automated Ingestion — Campus placement emails are continuously captured from Gmail via Cloud Functions.
- AI-Powered Extraction — Google Gemini automatically extracts company, role, CTC, eligibility criteria, application links, and deadlines from raw email text.
- Application Status Tracking — Track your job pipeline across custom statuses: Pending, Applied, OA, Interview, HR, Offer, Missed, Rejected, or Ignored.
- Real-Time Eligibility Matching — Instantly compares your CGPA, branch, and backlogs against each opportunity's cutoffs with detailed per-criteria breakdowns.
- Deadline Countdowns — Visual urgency indicators and progress bars keep upcoming deadlines front-and-center.
- Push Notifications — Firebase Cloud Messaging (FCM) sends immediate alerts for new placements, status updates, and deadline reminders.
- Installable PWA — Native app experience on mobile and desktop complete with offline caching via Workbox.

### ⚡ Admin Console

- System Metrics — View active placements, processed email counts, and dispatch logs at a glance.
- Placement Management — Safely edit parsed fields, archive listings, or restore them with optimistic concurrency control.
- User Access Control — Manage student email allowlists with instant access granting or revocation.
- Operational Activity Feed — Inspect raw Gemini parsing results per email with category-based filtering.

---

## 🛠️ Tech Stack

| Layer          | Technology                                                     |
| -------------- | -------------------------------------------------------------- |
| Frontend       | React 19, TypeScript 6, Vite 8, Tailwind CSS 4                 |
| UI Components  | shadcn/ui (base-nova), Lucide Icons                            |
| Backend        | Firebase Cloud Functions (Node.js 22)                          |
| AI Processing  | Google Gemini 3.1 Flash Lite                                   |
| Database       | Cloud Firestore                                                |
| Authentication | Firebase Auth (Google OAuth via Google Identity Services)      |
| Notifications  | Firebase Cloud Messaging (FCM)                                 |
| Hosting        | Vercel (Frontend), Firebase (Cloud Functions + Security Rules) |
| PWA            | vite-plugin-pwa, Workbox                                       |

---

## 🏗️ Architecture & Data Flow

```
Gmail Inbox
   └──> Pub/Sub Push Notification
           └──> Cloud Function (onGmailPush)
                   └──> Gemini AI (Extracts Structured JSON)
                           └──> Firestore (placements/ Document)
                                   └──> React App (Real-time sync via onSnapshot)
                                           └──> Student Action (users/{email}/applications/{id})
```

### Authentication Flow

Authenticates via Google Identity Services. On sign-in, two Firestore collections determine authorization:

- allowed_users/{email} — Grants general student dashboard access (hasAccess).
- admins/{uid} — Must exist with active: true to unlock the Admin Console (isAdmin).

---

## ⚙️ Cloud Functions Reference

| Function                 | Trigger              | Purpose                                                            |
| ------------------------ | -------------------- | ------------------------------------------------------------------ |
| onGmailPush              | Pub/Sub (Gmail push) | Parses incoming emails, invokes Gemini AI, updates Firestore.      |
| sendDeadlineReminder     | Scheduled (Hourly)   | Dispatches personalized deadline reminder push notifications.      |
| expirePlacement          | Scheduled            | Automatically marks past-deadline opportunities as Expired.        |
| manageNotificationTopics | Callable             | Handles subscribing/unsubscribing FCM tokens.                      |
| setupGmailWatch          | Callable             | Initializes the initial Gmail API push notification watch.         |
| refreshGmailWatch        | Scheduled            | Automatically refreshes Gmail watch before its 24-hour expiration. |
| getAdminOverview         | Callable             | Aggregates system metrics and activity logs for the admin view.    |

---

## 💻 Local Development

If you want to run or inspect the codebase locally:

### Prerequisites

- Node.js ≥ 22
- pnpm installed globally (npm i -g pnpm)
- Firebase CLI (npm i -g firebase-tools)
- A Firebase project with Auth, Firestore, and Functions enabled

### Quick Start

1. Clone the repository

   ```bash
   git clone https://github.com/amitkio/placement-tracker.git
   cd placement-tracker
   pnpm install
   ```

2. Configure Environment Variables
   Create a .env.local file in the root directory:

   ```env
   VITE_FIREBASE_API_KEY=your_api_key
   VITE_FIREBASE_AUTH_DOMAIN=placements.amitkris.dev
   VITE_FIREBASE_PROJECT_ID=placement-logs
   VITE_FIREBASE_STORAGE_BUCKET=placement-logs.firebasestorage.app
   VITE_FIREBASE_MESSAGING_SENDER_ID=442559044748
   VITE_FIREBASE_APP_ID=your_app_id
   VITE_FIREBASE_VAPID_KEY=your_vapid_key
   VITE_GOOGLE_CLIENT_ID=your_client_id
   ```

3. Run Development Server

   ```bash
   pnpm dev
   ```

---

## 🚀 Deployment

### Frontend (Vercel)

The repository automatically deploys to Vercel on git push. Single Page Application (SPA) rewrite rules are handled in vercel.json.

### Backend (Firebase)

To deploy Cloud Functions, Firestore Security Rules, and Indexes:

```bash
cd functions
pnpm install && pnpm build

firebase deploy --only functions,firestore:rules,firestore:indexes
```

---

## 📄 License

Distributed under the MIT License. See LICENSE.md for details.
