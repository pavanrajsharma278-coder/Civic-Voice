# CIVIC VOICE — Bengaluru Civic Accountability & GIS Platform

**Tagline:** *YOUR CITY. YOUR VOICE. YOUR FUTURE.*

Civic Voice is a full-stack GovTech civic grievance, public participation, GIS mapping, and municipal accountability web platform built for **Bengaluru, Karnataka, India**, architected for multi-city expansion across Indian municipalities.

---

## Core Architecture & Capabilities

- **Frontend:** Next.js 15 (App Router), React 19, TypeScript (strict), Tailwind CSS, Framer Motion (`prefers-reduced-motion` aware), Recharts, Lucide Icons.
- **Interactive Bengaluru GIS:** Leaflet + OpenStreetMap / CARTO tiles + `leaflet.markercluster` + `leaflet.heat` with Red (Unresolved/Overdue), Yellow (Acknowledged/Investigating/In Action), and Green (Resolved & Verified) markers, area search, GPS detection, and Map/List view switching.
- **Backend & Database:** PostgreSQL + Prisma ORM with transactional ACID guarantees, indexed bounding-box + Haversine spatial matching, outbox `DispatchRecord` queue with retry backoff, and immutable `AuditLog` + `ComplaintStatusHistory`.
- **17 Civic Categories & 11-Stage Lifecycle:** Strict server-enforced state machine (`SUBMITTED` → `RECEIVED_BY_CIVIC_VOICE` → `ROUTING_INITIATED` → `DEPARTMENT_DELIVERY_CONFIRMED` → `DEPARTMENT_ACKNOWLEDGED` → `OFFICER_ASSIGNED` → `INVESTIGATION_STARTED` → `ACTION_INITIATED` → `RESOLUTION_SUBMITTED` → `CITIZEN_VERIFICATION` → `CLOSED`).
- **Community Voice Index (CVI):** Deterministic server-computed public attention score factoring unique supporters, linked cluster reports, spatial spread, complaint age, overdue hours, category severity, and department responsiveness.
- **Honest Authentication & Routing:**
  - Supports Mobile & Email OTP verification via **Resend** (Email) and **Twilio** (SMS), plus an explicit **Local Development OTP Mode** (`AUTH_DEV_OTP_MODE="true"` in non-production) that never falsely claims external SMS/email delivery.
  - Department routing explicitly separates *Stored in Civic Voice*, *Routed Internally*, *Sent Externally*, *External Delivery Confirmed*, and *Department Officially Acknowledged*.
- **Four Role-Locked Portals:** Citizen Dashboard (`/dashboard`), Jurisdiction-Scoped Officer Portal (`/officer`), Contractor Before/After Work Portal (`/contractor`), and Master Administration Console (`/admin`), plus Public Accountability Analytics (`/analytics`) and Verified Responsibility Directory (`/directory`).

---

## Local Development Setup (Windows / macOS / Linux)

1. **Install Dependencies:**
   ```bash
   npm install
   ```
2. **Start PostgreSQL:**
   - **Option A (Zero-install embedded PostgreSQL included in repo):**
     ```bash
     npm run db:start
     ```
   - **Option B (Docker PostGIS):**
     ```bash
     docker compose up -d
     ```
3. **Migrate & Seed Bengaluru Demonstration Dataset:**
   ```bash
   npx prisma migrate dev
   npx prisma db seed
   ```
4. **Launch Development or Production Server:**
   ```bash
   npm run dev
   # or for production:
   npm run build
   npm run start
   ```

---

## Demonstration Accounts (Non-Production Demo Dataset)

Password for all demo personas: `CivicVoice@2026!`

| Role | Email | Portal |
| :--- | :--- | :--- |
| Citizen | `citizen@civicvoice.local` | `/dashboard` |
| Officer (South Zone) | `officer.south@civicvoice.local` | `/officer` |
| Department Admin (Roads) | `dept.roads@civicvoice.local` | `/officer` / `/admin` |
| Contractor (Infra) | `contractor.infra@civicvoice.local` | `/contractor` |
| Platform Administrator | `admin@civicvoice.local` | `/admin` |

> **Transparency Notice:** Demonstration records are tagged `isDemo: true` and `DEMO_SAMPLE`. Indicative Civic Voice SLA targets do not represent statutory government deadlines.

---

## Quality Assurance & Testing

```bash
npm run typecheck    # TypeScript strict validation
npm run test         # Vitest unit & integration suite
npm run test:e2e     # Playwright end-to-end browser verification
npm run build        # Production Next.js build verification
```

---

## Required Environment Variables (Production / Vercel)

Never commit `.env` or real secrets to GitHub. Configure these in **Vercel Project Settings → Environment Variables** (see [`.env.example`](.env.example)):

| Variable | Required in Production | Purpose |
| :--- | :--- | :--- |
| `DATABASE_URL` | **Yes** | Cloud PostgreSQL connection string (e.g., Neon or Supabase) |
| `SESSION_SECRET` | **Yes** | 64-char random hex secret for signing session cookies |
| `OTP_SECRET` | **Yes** | 64-char random hex secret for HMAC hashing OTP codes |
| `CRON_SECRET` | **Yes** | Random secret protecting `/api/v1/internal/cron/sweep` |
| `NEXT_PUBLIC_APP_URL` | **Yes** | Your deployed HTTPS URL (e.g., `https://your-app.vercel.app`) |
| `NEXT_PUBLIC_DEFAULT_CITY` | Recommended | Default city slug (`bengaluru`) |
| `STORAGE_DRIVER` | Recommended | Use `vercel-blob` on Vercel (`local` is for local dev only) |
| `BLOB_READ_WRITE_TOKEN` | **Yes (for uploads)** | Automatically added when you attach a Vercel Blob store |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` | Optional | Universal SMTP (e.g., Gmail App Password) for sending Email OTP & alerts to any address |
| `RESEND_API_KEY` | Optional | Resend API key for Email OTP delivery |
| `EMAIL_FROM` | Optional | Verified sender address for Resend emails |
| `TWILIO_ACCOUNT_SID` / `TWILIO_AUTH_TOKEN` / `TWILIO_PHONE_NUMBER` | Optional | Twilio credentials for SMS OTP & SMS alerts |
| `MSG91_AUTH_KEY` / `MSG91_TEMPLATE_ID` / `MSG91_SENDER_ID` | Optional | MSG91 credentials for India DLT-compliant SMS OTP |
| `DEFAULT_INCLUDE_DEMO` | Optional | Set `false` in production (default) to hide demo samples unless toggled |
| `NEXT_PUBLIC_ENABLE_DEMO_LOGIN` | Optional | Set `false` in production (default) to hide one-click demo buttons |
| `AUTH_DEV_OTP_MODE` | Local Dev Only | Ignored when `NODE_ENV=production` |
