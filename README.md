# Bulldog Bank

A multi-school student points & rewards platform: students earn points from staff for
behavior/academics/attendance/citizenship and redeem them at a school "mall". Includes
leaderboards (school-wide, homeroom, team) and full admin tooling.

## Tech Stack

- Next.js 15 (App Router) + React 19 + Tailwind CSS
- NextAuth v5 (Google SSO, domain-restricted)
- Prisma + PostgreSQL
- Vercel Blob for product images

## Local App URL

Once running, open: **http://localhost:3000/login**

You'll see a "Sign in with Google" button. Click it to start the SSO flow.

---

## Google OAuth Setup (CRITICAL — read before testing)

The `invalid_client` error means credentials are wrong or the app type is incorrect.

### Step-by-step in Google Cloud Console

1. Go to [console.cloud.google.com](https://console.cloud.google.com/)
2. Create a project (or select an existing one)
3. In the left menu: **APIs & Services → OAuth consent screen**
   - User type: **Internal** (if using Google Workspace) or **External** for testing
   - Fill in App name, support email, developer email → Save
4. In the left menu: **APIs & Services → Credentials**
5. Click **+ CREATE CREDENTIALS → OAuth 2.0 Client IDs**
6. Application type: **Web application** ← THIS IS THE CRITICAL PART. NOT "Desktop app".
7. Name it anything (e.g. "Student Rewards Dev")
8. Under **Authorized redirect URIs**, click **+ ADD URI** and add:
   - `http://localhost:3000/api/auth/callback/google` (for local dev)
   - `https://yourapp.vercel.app/api/auth/callback/google` (for production — add later)
9. Click **Create** → copy the **Client ID** and **Client Secret**

### Then update your `.env.local`:

```
GOOGLE_CLIENT_ID=<paste your Client ID here>
GOOGLE_CLIENT_SECRET=<paste your Client Secret here>
```

Restart the dev server after editing `.env.local`.

---

## Local Setup

1. Copy `.env.local.example` to `.env.local` and fill in values:
   - `DATABASE_URL` — Postgres connection string (Vercel Postgres, Neon, etc.)
   - `NEXTAUTH_SECRET` — generate with `openssl rand -base64 32`
   - `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` — from Google Cloud Console (see OAuth setup above)
   - `ALLOWED_GOOGLE_DOMAIN` — e.g. `yourdomain.edu` (leave blank to allow any Google account in dev)
   - `BLOB_READ_WRITE_TOKEN` — Vercel Blob token (for product image uploads, optional for dev)

2. Install dependencies:
   ```bash
   npm install
   ```

3. Push the schema to your database:
   ```bash
   npx prisma migrate dev --name init
   ```

4. Seed sample data (2 schools, 50 products, ~225 students/school, 75 staff/school):
   ```bash
   npm run seed
   ```

5. Run the dev server:
   ```bash
   npm run dev
   ```

## Logging In

Login is via Google SSO. To log in as a real user, an admin must add your Google account's
email to the `staff` table (role `admin` or `teacher`) via `/admin/staff`, or add it to a
`student` record's `google_email` column for student access. The seed script creates one
admin per school with a placeholder email (`<slug>.staff1@example.edu`) — update this to a
real address via Prisma Studio (`npx prisma studio`) to get started.

## Key Routes

- `/dashboard` — role-based home (student / teacher / admin)
- `/dashboard/award-points` — teacher/admin point award form
- `/leaderboards` — school-wide, homeroom, and team leaderboards
- `/store`, `/store/cart`, `/orders` — student shopping + order history
- `/admin/orders` — approval/completion queue
- `/admin/products`, `/admin/products/upload` — store management + CSV bulk upload
- `/admin/students/upload` — student roster CSV upload
- `/admin/staff` — staff management
- `/admin/settings` — point caps, categories, store open/closed

## Deployment (Vercel)

1. Push to GitHub, import into Vercel.
2. Set all env vars from `.env.local.example` in the Vercel project settings
   (`NEXTAUTH_URL` = your production URL).
3. Add the production callback URL to Google Cloud Console:
   `https://yourdomain.vercel.app/api/auth/callback/google`
4. Run `npx prisma migrate deploy` against the production database.
"# pcs-ticket-mall-system" 
"# pcs-ticket-mall-system" 
"# pcs-ticket-mall-system" 
"# pcs-ticket-mall-system" 
"# pcs-ticket-mall-system" 
"# pcs-ticket-mall-system" 

## Charged & Ready (Chromebook battery add-on)

Tracks how well students keep their Chromebooks charged and which batteries need
replacing, using **read-only** Google data. It is an **add-on**: all code lives in
`lib/charged-ready/`, `app/charged-ready/`, `app/api/charged-ready/` and
`app/api/cron/cr-collect/`, with its own `cr_*` tables (no foreign keys into core
tables). The only edits to existing files are the nav link in `components/NavBar.tsx`,
one daily cron line in `vercel.json`, and the new models appended to `prisma/schema.prisma`.

**Two locks, both must be open, or the add-on is invisible and inert**
1. `CHARGED_READY_ENABLED=true` (Vercel env var): deployment-wide kill switch.
   Unset = no menu link, pages 404, APIs 404, cron does nothing.
2. A `cr_school_configs` row with `enabled = true` for the school: the add-on is
   switched on for that school (this is what is toggled when it is sold to a school).

Within an enabled school, its admins control **Collect battery data**, **Charged & Ready
points** and **Preview mode** on Charged & Ready → Settings (columns on the same row).

**Who sees it:** admins of an enabled school, plus "C&R admins" (teachers/power users
added on Charged & Ready → Settings). Checked per request, so no sign-out needed.

**Per-school Google connection** (`cr_school_configs`): `google_customer_id`,
`student_ou_paths` (one or more OUs, sub-OUs included), `timezone`, and optional
`google_admin_subject` (only when the school connects by domain-wide delegation rather
than assigning the read-only role to the service account). The service-account key is
never stored in the database: `GOOGLE_CR_SA_KEY` env var (JSON or base64 of it).

**Google setup per school (read-only):** Chrome Management API + Admin SDK API enabled on
the service account's project; the school's Admin console grants *Manage ChromeOS Devices
(read only)*; Device settings for the student OU: *Report device telemetry* on,
*Device status report upload frequency* = 60 minutes.

**Enable for a school:** create the tables, then insert its row, e.g.
`INSERT INTO cr_school_configs (school_id, enabled, google_customer_id, student_ou_paths, updated_at) VALUES (1, true, 'C023j18hl', ARRAY['/Central/Students'], now());`
(In the multi-school platform this becomes a toggle in the provisioning console.)

**Schedule:** hourly on school days via a GitHub Actions workflow (Vercel Hobby only allows
daily crons) plus one daily backstop in `vercel.json`. Each run covers every school with
the add-on and its collector on, asks Google for the last ~6–48 h and dedupes, so a missed
run loses nothing.

**Tests:** `npx tsx --test lib/charged-ready/__tests__/*.test.ts`

**Privacy:** device data linked to a student is part of the student record. Only that
school's admins and C&R admins can see it; nothing student-identifying is logged.
