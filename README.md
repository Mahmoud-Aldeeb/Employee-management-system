# Employee Management System

[![Server CI](https://github.com/Mahmoud-Aldeeb/Employee-management-system/actions/workflows/server-ci.yml/badge.svg)](https://github.com/Mahmoud-Aldeeb/Employee-management-system/actions/workflows/server-ci.yml)
[![Web CI](https://github.com/Mahmoud-Aldeeb/Employee-management-system/actions/workflows/web-ci.yml/badge.svg)](https://github.com/Mahmoud-Aldeeb/Employee-management-system/actions/workflows/web-ci.yml)

An HR portal for a single company. One sign-in page for everyone: the account's role decides whether the day starts on an admin dashboard or on the employee's own clock-in card. Admins keep the employee records, salaries, work locations, holidays and company settings, run the monthly payroll and read the audit log; managers decide the leave and attendance corrections of the people who report to them; employees clock in and out, request leave, upload their documents and download their payslips. The signed-in app is in English and Arabic, with the Arabic pages laid out right to left.

Live demo: **https://employee-management-system-rust-seven.vercel.app/login**. The "Explore as Admin" and "Explore as Employee" buttons open a session on sample data. The sample company is rebuilt every night at 03:00 Cairo time, so anything a visitor changes is gone by morning.

## Screenshots

Taken from the live demo, signed in with the demo accounts.

| Page | English | العربية |
| --- | --- | --- |
| Dashboard | <img src="docs/screenshots/dashboard-en.png" width="440" alt="Admin dashboard in English"> | <img src="docs/screenshots/dashboard-ar.png" width="440" alt="Admin dashboard in Arabic"> |
| Employees | <img src="docs/screenshots/employees-en.png" width="440" alt="Employee cards in English"> | <img src="docs/screenshots/employees-ar.png" width="440" alt="Employee cards in Arabic"> |
| Employee leave panel | <img src="docs/screenshots/employee-leave-en.png" width="440" alt="Leave allowance panel for one employee in English"> | <img src="docs/screenshots/employee-leave-ar.png" width="440" alt="Leave allowance panel for one employee in Arabic"> |
| Attendance | <img src="docs/screenshots/attendance-en.png" width="440" alt="Employee attendance page in English"> | <img src="docs/screenshots/attendance-ar.png" width="440" alt="Employee attendance page in Arabic"> |
| Leave management | <img src="docs/screenshots/leave-en.png" width="440" alt="Leave management in English"> | <img src="docs/screenshots/leave-ar.png" width="440" alt="Leave management in Arabic"> |
| Payslips | <img src="docs/screenshots/payslips-en.png" width="440" alt="Payslips in English"> | <img src="docs/screenshots/payslips-ar.png" width="440" alt="Payslips in Arabic"> |
| Settings | <img src="docs/screenshots/settings-en.png" width="440" alt="Company settings in English"> | <img src="docs/screenshots/settings-ar.png" width="440" alt="Company settings in Arabic"> |

## Features

### Admin

- **Employees.** Create, edit and deactivate people, each with a login account, a staff number (`EMP-001`), a department, a position, a join date and a manager. Search, filter by department, export the list as CSV.
- **Excel import.** Upload a sheet of new employees and see every row with what is wrong with it before anything is written, then import all rows or none in one transaction. The sheet can name each person's manager, and the invitation emails go out only after the second click.
- **Salaries.** A salary is a basic figure plus named lines, each an amount or a percentage of the basic, each an earning or a deduction, so insurance, tax and a loan each get their own row on the payslip. The app never works out a tax or insurance rate itself; the accountant's figures go in as lines.
- **Attendance oversight.** Work locations with a radius, per-employee exemptions for field and remote staff, the public holiday calendar, and the corrections queue with the evidence each request carries.
- **Leave.** Every request with its approval chain and the approver it waits for, decisions taken by the admin when a manager is away, a per-employee yearly allowance that replaces the computed one with a reason, and cancellation requests.
- **Payroll.** Preview a month before anything is written, run it to issue one payslip per employee, export the month as an Excel sheet (with CSV next to it), download or print a payslip as PDF.
- **Documents.** Upload, list, download and delete an employee's documents (PDF, JPEG or PNG, 10 MB each, 20 per employee).
- **Company settings.** Company name, currency, workday start and end, late grace, weekend days, departments, the payroll rules and the leave rules.
- **Admin access.** Give an employee admin rights with a subset of the three permissions, link the admin account to an employee record, and remove access again. The owner account and the last admin cannot be removed.
- **Dashboard and analytics.** Headcount, today's attendance, pending leave, the month's payroll, a seven-day attendance trend, who is out today, headcount by department, and an analytics page with the attendance trend, leave breakdown, working hours and department activity.
- **Audit log.** Every administrative action with the values before and after, searchable and filterable, readable by the company owner.

### Manager

Any employee who has direct reports. There is no separate manager role: the reporting line decides.

- Leave requests from their reports arrive in their queue, and the current approver decides; a request moves up the chain one step at a time.
- Attendance correction requests from their reports, with the evidence the employee attached.
- Notifications for each request, decision and reminder.
- The team calendar: admins see every leave; everyone else sees their own requests and their department's approved leave, with the leave type hidden for colleagues.

### Employee

- **Attendance.** Clock in and out from the browser. When the company has work locations, a clock-in is accepted only inside one of them, judged on the server from the device's position, its accuracy and the age of the reading. History, calendar and working-hours stats, day types (full, three-quarter, half, short) and late or absent flags.
- **Corrections.** Ask for a missing check-out, a missing check-in, a wrong time or a failed location check, with a note and an optional file; the direct manager decides.
- **Leave.** Balance by type for the year, apply for annual, casual or sick leave, withdraw a pending request, ask to cancel an approved one, and follow the approval chain.
- **Payslips.** Own payslips, newest first, with the earning and deduction lines behind the net figure, a PDF download and a print view.
- **Documents.** Upload and manage their own documents.
- **Profile, password, notifications, team calendar.**

## Architecture

```mermaid
flowchart LR
  B[Browser] -->|pages and /api/*| W["Next.js web"]
  W -->|"/api/* rewrite"| A["NestJS API"]
  A --> DB[("MongoDB replica set")]
  A --> SMTP["SMTP"]
  I["Inngest"] -->|"scheduled and delayed jobs"| A
```

The browser only talks to the Next.js origin. `/api/*` is rewritten to the NestJS API, so the session cookies are first-party and the API never has to be reachable from the browser directly. The API also accepts the origins listed in `CLIENT_URL`, with credentials.

Sessions are httpOnly cookies: a 15-minute access token and a 7-day refresh token that is stored hashed, rotated on every use and revoked on logout and password change. A 401 from the API makes the web app refresh once and retry the request, with a single refresh in flight across tabs.

Everything that decides money or access is decided by the API: net salary, payslip ownership, permissions, the leave balance and the attendance day. The web app hides what an account cannot do, and the API enforces it again.

## Stack

| Area | Technology |
| --- | --- |
| Frontend | Next.js 16 (App Router, Cache Components), React 19, TypeScript, Tailwind CSS 4, TanStack Query 5, React Hook Form with Zod, Recharts |
| Backend | NestJS 12, TypeScript, Mongoose 9, Passport JWT, class-validator, Helmet, express-rate-limit |
| Database | MongoDB 7, transactions on a replica set |
| Jobs and mail | Inngest (delayed and scheduled functions), Nodemailer over SMTP |
| Tests | Vitest, Testing Library, MSW, Supertest, Playwright |
| Runtime and CI | Node.js 24, GitHub Actions, Docker, Vercel |

## Quick start

### Docker

The compose file starts MongoDB as a single-node replica set, the API and the web app, and waits for each to be healthy before the next.

```bash
git clone https://github.com/Mahmoud-Aldeeb/Employee-management-system.git
cd Employee-management-system
docker compose up --build
```

Open http://localhost:3000 and use the demo buttons on the sign-in page. To create a real admin instead:

```bash
docker compose exec api node dist/seed.js
```

That creates the account named by `ADMIN_EMAIL` and `ADMIN_PASSWORD` in the compose environment (`admin@ems.local` / `ChangeMe#12345` unless you export your own before `docker compose up`).

### Manual

Requirements: Node.js 24 and a MongoDB 7 database that supports transactions. A local `mongod --replSet rs0` works, and so does a MongoDB Atlas cluster.

```bash
# API
cd server-nest
cp .env.example .env        # set MONGODB_URL, the two JWT secrets and CLIENT_URL
npm install
npm run seed                # creates the admin from ADMIN_EMAIL / ADMIN_PASSWORD
npm run start:dev           # http://localhost:4000

# Web, in a second terminal
cd web
printf 'API_URL=http://localhost:4000\n' > .env.local
npm install
npm run dev                 # http://localhost:3000
```

Open http://localhost:3000. The API listens on port 4000 (`PORT`), the web app on 3000 and proxies `/api/*` to the API. Swagger UI is at http://localhost:4000/api/docs, and `GET /api/health` reports the service and database state (HTTP 503 when the database is unreachable).

### Environment variables

API (`server-nest/.env`):

| Variable | Required | Purpose |
| --- | --- | --- |
| `MONGODB_URL` | yes | MongoDB connection string. Transactions need a replica set, so `?replicaSet=...` or a single-node set. |
| `JWT_SECRET` | yes | Signs the 15-minute access token. 32 characters or more. |
| `JWT_REFRESH_SECRET` | yes | Signs the 7-day refresh token. A different value from `JWT_SECRET`. |
| `CLIENT_URL` | yes | The web origin allowed by CORS. Comma-separated for more than one. |
| `PORT` | no | API port, 4000 by default. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | for the seed | The account `npm run seed` creates. Without them the seed exits with a message. |
| `SMTP_HOST` | no | Mail relay, `smtp-relay.brevo.com` by default. |
| `SMTP_PORT` | no | 587 by default. |
| `SMTP_USER`, `SMTP_PASS`, `SENDER_EMAIL` | for mail | Credentials and the From address for invitations, password resets and reminders. |
| `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY` | for jobs | Connect the app to Inngest so the delayed and scheduled functions run. |
| `DEMO_MODE` | no | `true` turns on the demo accounts, the nightly rebuild and the upload limits; `false` by default. |

Web (`web/.env.local`):

| Variable | Required | Purpose |
| --- | --- | --- |
| `API_URL` | yes | Origin of the NestJS API used by the `/api/*` rewrite. Required in a production build, `http://localhost:4000` in development. |

## Demo mode

With `DEMO_MODE=true` the sign-in page shows "Explore as Admin" and "Explore as Employee". Both open a session on accounts under the reserved `demo.example.com` domain, in the same company as the owner's admin account, so a visitor sees the employees, attendance, leave history and payslips an admin sees.

- The sample company is rebuilt from the dataset every night at 03:00 Cairo time. Accounts that sign in with an email and password are never touched, so the owner keeps their login.
- Nothing is ever emailed to a `demo.example.com` address, and reminder emails are off in demo mode.
- Visitors may upload documents, within smaller limits: 2 MB per file, 3 per employee, 20 MB across the demo, and anything older than a day is removed.
- Audit entries older than 180 days expire in demo mode. In a real install the audit log keeps everything.

## Testing and CI

| Level | Tooling | Command |
| --- | --- | --- |
| API unit | Vitest | `cd server-nest && npm test` |
| API integration | Vitest, Supertest, in-memory MongoDB replica set | `cd server-nest && npm run test:e2e` |
| Web unit and component | Vitest, Testing Library, MSW | `cd web && npm test` |
| End to end | Playwright, desktop and mobile projects, real API and database on throwaway ports | `cd web && npm run e2e` |

`npm run check` in either app runs that app's lint, type-check, tests and build.

Two GitHub Actions workflows run on every push to `master` and every pull request:

- **Server CI**: install, lint (oxlint), type-check, build, then the API integration suite on Node.js 24, with the MongoDB binaries cached between runs.
- **Web CI**: install, lint, type-check, unit tests and build, then the Playwright suite against a real API and an in-memory database; the run's report is uploaded as an artifact.

## Deployment

- **Web** runs on Vercel. The build needs `API_URL`.
- **API** runs on Vercel as a single function that loads the Nest app; `server-nest/src/main.ts` is the entry point, and the same file also serves the Inngest endpoint at `/api/inngest`.
- **Database** is a MongoDB Atlas cluster, which provides the replica set the transactions need.
- **Jobs** run on Inngest: automatic check-out, pending-leave reminders, the 11:30 attendance reminder, the 00:10 absence marking and the 03:00 demo rebuild.
- **Mail** goes out over SMTP; the default host is Brevo's relay.

## Leave rules

The defaults are the statutory numbers of the Egyptian Labour Law No. 14 of 2025, article 124 for annual leave and article 128 for casual leave. Each number is a company setting, so a company can raise or lower it without a code change; the shipped defaults are:

| Rule | Default and behaviour |
| --- | --- |
| Annual leave | 15 working days in the first year of service, 21 from the second year, 30 after ten completed years |
| First year | Pro-rated by the part of the year the employee was there for |
| Availability | Annual leave cannot start before 6 months of service |
| Casual leave | 7 working days a year, at most 2 working days per request, deducted from the annual balance |
| Sick leave | Recorded and uncapped; pay is a matter for social insurance, not for this app |
| Working days | Sunday to Thursday by default. Weekend days and public holidays never count as leave |
| Booking | A request is refused when it overlaps another request, exceeds the balance or breaks a rule above. Pending requests reserve their days, and a rejected request that is reopened is checked again |
| Balances | Calculated per calendar year, per leave type, with taken and pending days shown separately |
| Carry-over | Off by default. When a company turns it on, unused days move into the next year up to a cap (5 by default) |
| Allowance override | An admin can fix one employee's allowance for a year, with a reason; clearing it brings the computed number back |
| Approval | A request opens on the employee's direct manager and moves up the reporting line one step at a time; the current approver decides. Someone with nobody above them waits for an administrator, so nobody approves their own leave |

## Payroll rules

| Rule | Behaviour |
| --- | --- |
| Salary | A basic figure plus named components. A component is an earning or a deduction, and an amount or a percentage of the basic |
| Daily rate | The basic divided by the month's basis: a fixed number of days (30 by default) or the working days of that month, weekends and holidays excluded |
| Joiners | Someone who joined during the month is paid from their join date, and the earning lines are pro-rated with the basic |
| Absence | Each absent day costs `absencePayDays` days of pay (0 by default, so nothing is charged) |
| Lateness | Nothing by default. A company can charge a fixed number of days of pay per late day, or the late minutes pro rata against the workday length |
| Net pay | Paid basic plus earning lines, minus the deduction lines, the absence deduction and the lateness deduction |
| One payslip per month | A payslip is unique per employee and month. Running the same month again leaves the existing payslips alone, because the payslip is the decided record |
| Who is skipped | Deactivated employees, people who are not active, and people who joined after the month, each with the reason shown in the preview |
| Output | A PDF and a print view per payslip, and an Excel sheet (with CSV next to it) for the whole month |
| Currency | Every amount on screen, on a payslip and in an export is written in the company's currency, with two decimals |

The month's attendance is read once and priced in memory, so a run is a handful of queries whatever the headcount. A preview shows the same figures without writing anything.

## Repository layout

```text
.
├── server-nest/          NestJS API
│   ├── src/
│   │   ├── auth/         sign-in, sessions, guards, permissions
│   │   ├── users/        accounts
│   │   ├── employees/    employee records, staff numbers, reporting line, Excel import
│   │   ├── salaries/     basic pay and components
│   │   ├── attendance/   clock in and out, day types, locations, corrections, absences
│   │   ├── leave/        policy, balances, approval chain, calendar
│   │   ├── payroll/      the monthly run, preview and export
│   │   ├── payslips/     payslip records, PDF and Excel
│   │   ├── documents/    employee documents
│   │   ├── workplaces/   work locations and their radius
│   │   ├── holidays/     public holidays
│   │   ├── company-settings/  the settings every other module reads
│   │   ├── admin-access/ granting and removing admin rights
│   │   ├── audit/        audit log
│   │   ├── notifications/ in-app notifications
│   │   ├── dashboard/    admin and employee dashboards
│   │   ├── analytics/    charts data
│   │   ├── demo/         demo accounts and the sample dataset
│   │   ├── inngest/      background functions
│   │   ├── mail/         email templates and delivery
│   │   └── maintenance/  startup migrations and retention
│   └── test/             unit and API integration suites
├── web/                  Next.js app
│   ├── app/[locale]/     pages, one tree per language
│   ├── components/       UI grouped by feature
│   ├── hooks/            TanStack Query hooks, one file per resource
│   ├── lib/              API client, i18n, formatting, helpers
│   ├── tests/            Vitest suites
│   └── e2e/              Playwright specs
├── docs/screenshots/     the images above
└── docker-compose.yml    MongoDB, API and web together
```

`server-nest/README.md` covers the API surface, the permission model, the data models and the test setup. `web/README.md` covers the app structure, routing, the i18n setup and the component conventions.

The original JavaScript version of this project is preserved under the `legacy-mern-js` tag.
