# Employee Management System

[![Server CI](https://github.com/Mahmoud-Aldeeb/Employee-management-system/actions/workflows/server-ci.yml/badge.svg)](https://github.com/Mahmoud-Aldeeb/Employee-management-system/actions/workflows/server-ci.yml)
[![Web CI](https://github.com/Mahmoud-Aldeeb/Employee-management-system/actions/workflows/web-ci.yml/badge.svg)](https://github.com/Mahmoud-Aldeeb/Employee-management-system/actions/workflows/web-ci.yml)
[![Live Demo](https://img.shields.io/badge/Live_Demo-Vercel-000000?style=flat&logo=vercel&logoColor=white)](https://employee-management-system-rust-seven.vercel.app/login)

A full-stack HR portal with separate **Admin** and **Employee** experiences: employees, attendance, leave approvals, payslips and analytics.

### Built With

[![Tech Stack](https://skillicons.dev/icons?i=nextjs,react,nestjs,ts,tailwind,mongodb,docker,vitest,githubactions,vercel)](https://skillicons.dev)

![TanStack Query](https://img.shields.io/badge/TanStack_Query-FF4154?style=flat-square&logo=react-query&logoColor=white)
![React Hook Form](https://img.shields.io/badge/React_Hook_Form-EC5990?style=flat-square&logo=reacthookform&logoColor=white)
![Zod](https://img.shields.io/badge/Zod-3E67B1?style=flat-square&logo=zod&logoColor=white)
![Mongoose](https://img.shields.io/badge/Mongoose-880000?style=flat-square&logo=mongoose&logoColor=white)
![JWT](https://img.shields.io/badge/JWT_Auth-000000?style=flat-square&logo=jsonwebtokens&logoColor=white)
![Inngest](https://img.shields.io/badge/Inngest-111827?style=flat-square)
![Playwright](https://img.shields.io/badge/Playwright-2EAD33?style=flat-square&logo=playwright&logoColor=white)
![Swagger](https://img.shields.io/badge/Swagger_Docs-85EA2D?style=flat-square&logo=swagger&logoColor=black)

🔗 **[Open Live Demo](https://employee-management-system-rust-seven.vercel.app/login)**

## Why this project

This is a rebuild of an earlier JavaScript MERN app. The goal was to move it to a production-style architecture: typed end to end, secure session handling, validated APIs, automated tests and CI. The original version is preserved under the [`legacy-mern-js`](https://github.com/Mahmoud-Aldeeb/Employee-management-system/tree/legacy-mern-js) tag.

## Features

- **Role-based access:** one sign-in page for everyone; the account's role decides whether the dashboard opens as an admin or an employee, and admin routes are enforced again by the API
- **Employees:** create, edit and soft-delete with a linked login account, department filter, search, CSV export
- **Excel import:** an admin uploads a sheet of new employees, sees every row with what is wrong with it before anything is written, then imports them all or none in one transaction. The sheet can name each person's manager, and the invitation emails go out only after the second click
- **Attendance:** clock in/out with Africa/Cairo day boundaries, table and calendar views, working-hours stats
- **Leave:** requests with validation, an approval chain that follows the reporting line where the current approver decides, history and balances per type
- **Payslips:** generated per month with the net salary calculated on the server, printable view, readable by their owner or an admin
- **Salary components:** a salary is a basic figure plus named lines, each either an amount or a percentage of the basic salary, so insurance, tax and a loan each have their own row on the payslip instead of one anonymous deductions figure. The app never works out a tax or insurance rate itself: the accountant's figures go in as lines. A salary stored as the three old figures is read as the two lines it stood for, and a background migration turns the stored records into components once, after the API is already answering
- **Analytics:** attendance trend, leave breakdown, working hours and department activity
- **Background jobs (Inngest):** automatic check-out, automatic absence marking, pending-leave reminders, daily attendance reminders by email
- **Responsive:** tested on desktop and mobile viewports
- **Team calendar:** a month view of who is out, with department filter for admins; employees see their own requests and the approved leave of their department without its type

- **Dashboard:** one page that adapts to the role. Admins get KPIs, the pending leave requests across the company, who is out today, a 7-day attendance trend and a department breakdown; employees get clock in/out, their current salary, leave balance and latest payslip
- **Audit log:** every administrative action (employee and salary changes, leave decisions, payslips, admin sign-ins, password changes) is recorded with the values before and after, saved in the same transaction as the change and never containing a password or secret; searchable, filterable and paginated, and kept for 180 days
- **Demo mode:** one-click "Explore as Admin / Employee" into the company's own data, rebuilt every night with realistic history, so a visitor sees exactly what the admin sees
- **Work locations:** admins define one or more places (name, position and radius, with a "use my current location" helper). Employees can clock in only when their device is inside an active place; field and remote staff can be exempted one by one. The check runs on the server (haversine distance, with a capped tolerance for the reported GPS accuracy and a freshness check on the reading), clocking out is never blocked but its location is recorded, and the position is kept rounded to about a kilometre, never as the raw reading. A browser location can be spoofed, so this is a strong deterrent and an audit trail rather than a guarantee

## Location checks and attendance flags

The position behind a clock-in is self-reported: the browser sends the latitude, longitude, accuracy and the time it took the reading, and the server can only judge those numbers against the work location and the previous reading. The geofence around a work location stops honest mistakes, not someone who decides to send the office coordinates from home. So the unlikely readings are made visible instead: the position is stored rounded to about a kilometre, and every reading is compared with the one before it. A reading that would need faster-than-a-flight travel (over 900 km/h) or an accuracy no phone can produce (under one metre) is saved with a `locationFlag` reason and marked in the attendance history, so a manager reviews it instead of the system accepting it silently. A reading dated more than two minutes ahead is refused at check-in as stale and is only flagged on a clock-out, where it is recorded anyway. The flag never blocks anything: a clock-in is accepted exactly as before, and the record keeps both the reading and the reason.

## Tech stack

| Area         | Technology                                                                                                                        |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| Frontend     | Next.js 16 (App Router, Cache Components), React 19, TypeScript, Tailwind CSS v4, TanStack Query, React Hook Form + Zod, Recharts |
| Backend      | NestJS 12, TypeScript, Mongoose / MongoDB, Passport JWT, class-validator, Helmet, express-rate-limit                              |
| Auth         | httpOnly cookies: short-lived access token + rotating refresh token                                                               |
| Jobs / email | Inngest, Nodemailer                                                                                                               |
| Testing      | Vitest, Testing Library, MSW, Supertest, Playwright                                                                               |
| CI/CD        | GitHub Actions, Vercel                                                                                                            |

## Architecture

```mermaid
flowchart LR
  Browser -->|pages and /api/*| Web["Next.js (web)"]
  Web -->|"/api/* rewrite"| API["NestJS (server-nest)"]
  API --> DB[("MongoDB")]
  API --> Mail["SMTP"]
  Inngest["Inngest"] -->|"scheduled jobs"| API
```

The browser only talks to the Next.js origin. `/api/*` is proxied to the NestJS API, so cookies are first-party. The API also allows the origins listed in `CLIENT_URL` with credentials, for calls that do not go through the proxy.

### Authentication flow

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API (via Next.js rewrite)
  B->>A: POST /api/auth/login
  A-->>B: Set-Cookie access_token (15 min), refresh_token (7 days, path /api/auth)
  B->>A: GET /api/dashboard
  A-->>B: 401 (access token expired)
  B->>A: POST /api/auth/refresh
  A-->>B: new rotated cookies
  B->>A: retry GET /api/dashboard
  A-->>B: 200
```

## Engineering decisions

- **No tokens in `localStorage`.** Sessions live in httpOnly cookies. Refresh tokens are stored hashed, rotated on every use and revoked on logout and password change.
- **Server-side authority.** Net salary is calculated by the API, payslips are only readable by their owner or an admin, and request bodies are validated with DTOs that reject unknown fields.
- **Transactions.** Creating or updating an employee changes the user, the employee record and the salary atomically, and every audited change (including leave decisions and payslips) is saved in the same transaction as its audit entry, so there is never a change without a record or a record without a change.
- **Time zones.** Attendance days and "late" thresholds are computed in Africa/Cairo on the server, independent of the client clock.
- **Server state with TanStack Query.** Every mutation invalidates the affected data, so pages stay consistent without manual refetching.
- **Rate limiting.** Login attempts are limited per email. `@nestjs/throttler` was replaced with `express-rate-limit` because Nest 12 is ESM-only and the CommonJS throttler could not be loaded by the Vercel function runtime.
- **Tests at every level.** Component tests with mocked network (MSW), API tests against an in-memory MongoDB replica set, and end-to-end tests against the real stack.

## Testing

| Level              | Tooling                                                        | Run                                  |
| ------------------ | -------------------------------------------------------------- | ------------------------------------ |
| API integration    | Vitest, Supertest, in-memory MongoDB replica set               | `cd server-nest && npm run test:e2e` |
| Unit and component | Vitest, Testing Library, MSW                                   | `cd web && npm test`                 |
| End to end         | Playwright (desktop and mobile), full stack on throwaway ports | `cd web && npm run e2e`              |

GitHub Actions runs lint, type-check, unit tests, build and the end-to-end suite on every pull request.

## Getting started

Requirements: Node.js 24 and a MongoDB database (transactions need a replica set; MongoDB Atlas works).

```bash
# API
cd server-nest
cp .env.example .env        # fill in the values
npm install
npm run seed                # creates the admin from ADMIN_EMAIL / ADMIN_PASSWORD
npm run start:dev           # listens on http://localhost:4000

# Web (second terminal)
cd web
cp .env.example .env.local  # API_URL=http://localhost:4000
npm install
npm run dev
```

Open http://localhost:3000. The API listens on **port 4000** (the `PORT` variable in `server-nest/.env`, defaulting to 4000 when it is not set); the web app runs on 3000 and proxies `/api/*` to the API, so the browser only talks to port 3000.

## Live demo and API docs

- **Try it without signing up:** the login page has "Explore as Admin" and "Explore as Employee" buttons (enabled with `DEMO_MODE=true`). They sign in to two accounts on the reserved `demo.example.com` domain that belong to the same company as the owner's admin account, so a visitor sees the same employees, dashboard, payslips and history the owner sees. The sample data is rebuilt every night at 03:00 Cairo time; the accounts that sign in with an email and password are never touched, so the owner keeps their login, and nothing is ever emailed to a `demo.example.com` address.
- **API documentation (Swagger UI):** `/api/docs` on the API origin. Sign in from the page itself or use the demo login, and the browser session authorizes the "Try it out" requests.
- **Health check:** `GET /api/health` returns the service and database status (HTTP 503 when the database is unreachable).

## Run everything with Docker

```bash
docker compose up --build
```

Open http://localhost:3000 and use the demo buttons. MongoDB runs as a single-node replica set (required for transactions). To create a real admin: `docker compose exec api node dist/seed.js`.

### Environment variables

| App         | Variable                                                           | Purpose                                                                                                                                           |
| ----------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| server-nest | `PORT`                                                             | Port the API listens on. Defaults to 4000, which is the port the web app and `docker-compose.yml` expect                                                           |
| server-nest | `MONGODB_URL`                                                      | MongoDB connection string                                                                                                                         |
| server-nest | `JWT_SECRET`, `JWT_REFRESH_SECRET`                                 | Token signing secrets (32+ characters)                                                                                                            |
| server-nest | `CLIENT_URL`                                                       | Frontend origin                                                                                                                                   |
| server-nest | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SENDER_EMAIL` | Email delivery                                                                                                                                    |
| server-nest | `ADMIN_EMAIL`, `ADMIN_PASSWORD`                                    | Seed script that creates the first admin                                                                                                          |
| server-nest | `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY`                         | Background jobs                                                                                                                                   |
| web         | `API_URL`                                                          | NestJS API origin used by the `/api` rewrite                                                                                                      |
| server-nest | `DEMO_MODE`                                                        | Enables the two "Explore as" buttons, the sample data they land in and the nightly rebuild of it, and turns off reminder emails; account emails (invitations, password resets) are still sent |

## Audit log

Admins open `/audit-log` to see who did what, to whom and when (Cairo time), with the old and new values of every changed field. Filters (event type, search, date range) and pagination run on the server through `GET /api/audit-logs`.

- Only administrative actions are recorded; passwords and secrets are never stored, because only an allow-list of fields is compared.
- Entries are kept. Only the demo, which visitors fill with activity, lets records older than 180 days go (MongoDB TTL index).
- The nightly rebuild clears what the `demo.example.com` accounts did and writes a realistic history back; what the owner's own admin account did stays.

## Leave policy (Egyptian Labor Law No. 14 of 2025)

| Rule         | Implementation                                                                                                                                                              |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Annual leave | 15 days in the first year, 21 days afterwards, 30 days after 10 years of service; available after 6 months of service                                                       |
| Casual leave | 7 days a year, at most 2 working days per request, deducted from the annual balance                                                                                         |
| Sick leave   | Tracked and not capped (pay is governed by social insurance)                                                                                                                |
| Working days | Sunday to Thursday; Friday and Saturday never consume leave                                                                                                                 |
| Booking      | Requests are refused when they overlap another request, exceed the balance or break a rule above; pending requests reserve days; reopening a rejected request is re-checked |

Balances are calculated per calendar year. Unused days can carry into the next year when a company turns that on (off by default, with a cap), and an admin can fix one employee's allowance for a year in place of the computed number. Simplifications: the age-50 and disability tiers are not modeled. The numbers and the carry-over cap are company settings; their defaults live in `server-nest/src/company-settings/company-settings.defaults.ts`.

## Repository structure

```text
web/            Next.js frontend, component tests and Playwright tests
server-nest/    NestJS API and integration tests
.github/        CI workflows
```

See [`web/README.md`](web/README.md) and [`server-nest/README.md`](server-nest/README.md) for details on each app.

## Roadmap

### Done

- Manager-chain leave approval: a request moves through the approvers in order and the current approver decides, not an admin for every request
- Attendance correction requests with manager approval
- Bulk monthly payroll run
- Public holidays excluded from leave: a company holiday is never a working day and never consumes leave
- Company settings: work start time, late grace, weekend days, departments and the currency every amount is written in
- Employee document upload by admins
- Payslip PDF download and print; a payslip with Arabic letters is printed from its browser page, and the downloaded PDF says so instead of printing question marks
- Excel export for payroll and payslips
- Admin permissions, and the link between an admin account and an employee record
- Admin access removal, with guards for the owner and the last admin
- Audit log

### Next

- Employee self-service document upload
- Arabic UI with RTL
- Finer roles (HR, department manager, accountant)
- Admin two-factor authentication
