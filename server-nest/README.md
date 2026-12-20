# server-nest

The NestJS API behind the Employee Management System. It owns the data, the rules and the permissions: sessions in httpOnly cookies, employee records and salaries, attendance and leave, the monthly payroll, payslips, documents, the audit log and the background jobs.

- Node.js 24, NestJS 12 (ESM, `"type": "module"`, imports end in `.js`), Mongoose 9 on MongoDB 7.
- Every write that touches more than one record runs in a transaction, so the database must be a replica set (a local single-node one or MongoDB Atlas).
- Swagger UI at `/api/docs`, health at `/api/health`.

## Running it alone

```bash
cd server-nest
cp .env.example .env      # MONGODB_URL, JWT_SECRET, JWT_REFRESH_SECRET, CLIENT_URL
npm install
npm run seed              # creates the admin named by ADMIN_EMAIL / ADMIN_PASSWORD
npm run start:dev         # http://localhost:4000, reloads on change
```

Point `MONGODB_URL` at a local replica set, for example `mongodb://localhost:27017/ems?replicaSet=rs0`, or at an Atlas cluster. The API starts on `PORT` (4000 by default). Nothing else is needed for a working install: the seed also writes the company settings record with the shipped defaults.

To run against a Mongo that already has data, skip the seed; the first admin is the account the seed creates, and an existing admin account is left alone unless you pass `--reset`.

| Command | What it does |
| --- | --- |
| `npm run start:dev` | Watch mode |
| `npm run build` / `npm run start:prod` | Production build (`dist/`) and `node dist/main` |
| `npm run seed` | Build, then create the admin from `ADMIN_EMAIL` / `ADMIN_PASSWORD`, plus the settings record |
| `npm run seed:reset` | The same, and reset that admin's password and revoke its sessions |
| `npm run lint` | oxlint with type-aware rules |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Unit suites |
| `npm run test:e2e` | API integration suites against an in-memory MongoDB replica set |
| `npm run check` | Lint, type-check, integration suites and build, in that order |
| `npm run migrate:admin-access`, `npm run migrate:revoked-access` | One-off backfills for admin access and revoked employee access |

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `MONGODB_URL` | yes | Connection string. Must be a replica set for transactions. |
| `JWT_SECRET` | yes | Access token secret, 32 characters or more. |
| `JWT_REFRESH_SECRET` | yes | Refresh token secret, 32 characters or more, different from `JWT_SECRET`. |
| `CLIENT_URL` | yes | Web origin allowed by CORS; comma-separated for several. |
| `PORT` | no | Defaults to 4000. |
| `NODE_ENV` | no | `development` by default; `test` skips the `.env` file. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | for the seed | The first admin account. |
| `SMTP_HOST` | no | `smtp-relay.brevo.com` by default. |
| `SMTP_PORT` | no | 587 by default. |
| `SMTP_USER`, `SMTP_PASS`, `SENDER_EMAIL` | for mail | Sender credentials and From address. |
| `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY` | for jobs | Read by the Inngest client and its `/api/inngest` endpoint. |
| `DEMO_MODE` | no | `false` by default; `true` enables the demo accounts, the sample data, the nightly rebuild, the smaller upload limits and the 180-day audit expiry. |

`src/config/env.validation.ts` is the Joi schema that checks these at boot: a missing or too-short required value stops the process with the name of the variable.

## Modules

| Module | Responsibility |
| --- | --- |
| `auth` | Sign-in, refresh, logout, password change, forgot and reset password, the JWT strategy and the guards |
| `users`, `sessions` | Accounts, hashed refresh tokens and their revocation |
| `employees` | Employee records, staff numbers, the reporting line, invitations, CSV export, Excel import |
| `salaries` | Basic pay and named components |
| `profile` | The signed-in user's own profile and salary |
| `attendance` | Clock in and out, day types, work-location checks, correction requests, absence marking |
| `leave` | Policy, balances, approval chain, cancellations, team calendar |
| `payroll` | Month preview, the run, the month's Excel and CSV |
| `payslips` | Payslip records, PDF and Excel |
| `documents` | Employee documents and their bytes |
| `workplaces` | Work locations and their radius |
| `holidays` | Public holidays |
| `company-settings` | The settings every other module reads |
| `admin-access` | Granting, editing and removing admin rights |
| `audit` | The audit log and its retention |
| `notifications` | In-app notifications |
| `dashboard`, `analytics` | Dashboard payloads and chart data |
| `demo` | Demo accounts and the sample dataset |
| `inngest` | Background functions |
| `mail` | Templates and SMTP delivery |
| `maintenance` | Startup migrations |
| `health`, `docs` | Health check and Swagger |

## API surface

Everything is under `/api`. "Signed in" means a valid session; the permission column is what the guard adds on top.

### Auth and session

| Method and path | Access |
| --- | --- |
| `POST /auth/login` | public, rate-limited per email |
| `POST /auth/refresh` | refresh cookie |
| `POST /auth/logout` | signed in |
| `POST /auth/forgot-password`, `POST /auth/reset-password` | public, rate-limited |
| `POST /auth/change-password` | signed in |
| `GET /auth/session` | signed in, returns the account behind the cookies |

### Employees and salaries

| Method and path | Access |
| --- | --- |
| `GET /employees` | admin |
| `GET /employees/directory` | admin; every employee with the fields a dropdown needs, no salaries |
| `GET /employees/:id/salary` | admin with `VIEW_SALARIES` |
| `POST /employees` | admin |
| `POST /employees/:id/invite` | admin |
| `PUT /employees/:id`, `DELETE /employees/:id` | admin |
| `GET /employees/import/template` | admin |
| `POST /employees/import/preview`, `POST /employees/import/commit` | admin |
| `GET /profile`, `POST /profile`, `GET /profile/salary` | signed in |

### Attendance

| Method and path | Access |
| --- | --- |
| `POST /attendance` | signed in; a clock-in or clock-out with the device position |
| `GET /attendance` | signed in; own records |
| `GET /attendance/policy` | signed in; workday, grace and the location requirement |
| `POST /attendance/corrections` | employee |
| `GET /attendance/corrections` | employee; own requests |
| `GET /attendance/corrections/:correctionId/evidence` | the requester or an approver |
| `GET /attendance/corrections/approvals` | employee; requests waiting for them |
| `GET /attendance/corrections/all` | admin, read-only |
| `PATCH /attendance/corrections/:id` | the current approver, or an admin as an override |

### Work locations, holidays and company settings

| Method and path | Access |
| --- | --- |
| `GET /workplaces` | admin |
| `POST /workplaces`, `PUT /workplaces/:id`, `DELETE /workplaces/:id` | admin with `EDIT_SETTINGS` |
| `GET /holidays` | signed in |
| `POST /holidays`, `PUT /holidays/:id`, `DELETE /holidays/:id` | admin with `EDIT_SETTINGS` |
| `GET /company-settings` | signed in |
| `PUT /company-settings` | admin with `EDIT_SETTINGS` |

### Leave and calendar

| Method and path | Access |
| --- | --- |
| `POST /leave` | signed in; validated against the balance and the policy |
| `GET /leave` | signed in; own requests, every request for an admin |
| `GET /leave/balance` | signed in |
| `GET /leave/approvers` | employee; who the request will go to |
| `GET /leave/approvals` | employee; requests waiting for them |
| `POST /leave/:id/withdraw` | the requester, while pending |
| `POST /leave/:id/cancellation`, `PATCH /leave/:id/cancellation` | the requester asks, the approver decides |
| `PATCH /leave/:id` | the current approver, or an admin as an override |
| `GET /leave/allowances/:employeeId`, `PUT`, `DELETE` | admin; the per-year allowance override |
| `GET /leave/calendar?month=YYYY-MM&department=` | signed in |

### Payroll and payslips

| Method and path | Access |
| --- | --- |
| `GET /payroll/preview` | admin with `VIEW_SALARIES` |
| `GET /payroll/export` | admin with `VIEW_SALARIES` |
| `POST /payroll/run` | admin with `RUN_PAYROLL` and `VIEW_SALARIES` |
| `GET /payslips` | signed in; own payslips, every payslip for an admin |
| `GET /payslips/export` | signed in; the same scope as the list, as Excel |
| `GET /payslips/:id`, `GET /payslips/:id/pdf` | the owner or an admin |
| `POST /payslips` | admin with `RUN_PAYROLL`; one payslip for one employee |

### Documents, admin access, audit, notifications

| Method and path | Access |
| --- | --- |
| `GET /documents/mine`, `GET /documents/mine/:documentId/file`, `POST /documents/mine`, `DELETE /documents/mine/:documentId` | employee; their own documents |
| `GET /employees/:employeeId/documents`, `POST`, `GET .../:documentId/file`, `DELETE .../:documentId` | admin |
| `GET /admin-access/admins`, `POST /admin-access/admins` | owner admin |
| `PATCH /admin-access/admins/:id/permissions` | owner admin |
| `POST /admin-access/admins/:id/employee` | owner admin; link an admin to an employee record |
| `DELETE /admin-access/admins/:id` | owner admin |
| `GET /audit-logs?action=&search=&from=&to=&page=&limit=` | owner admin |
| `GET /notifications`, `GET /notifications/unread-count`, `POST /notifications/read-all`, `PATCH /notifications/:id/read` | signed in |

### Dashboard, analytics, demo and operations

| Method and path | Access |
| --- | --- |
| `GET /dashboard` | signed in; the payload follows the role |
| `GET /analytics` | admin |
| `GET /demo/status` | public |
| `POST /demo/login` | public when `DEMO_MODE=true` |
| `GET /system-status`, `POST /system-status/test-email` | owner admin |
| `GET /health` | public |
| `POST /api/inngest` | Inngest, signed with `INNGEST_SIGNING_KEY` |
| `GET /api/docs` | Swagger UI |

## Authentication and sessions

- One sign-in for everyone: the account's role decides the landing page, and every admin route is checked again by the API.
- `access_token` lives 15 minutes, `refresh_token` 7 days and is scoped to `/api/auth`. Both are httpOnly and `SameSite=Lax`.
- Refresh tokens are stored as SHA-256 hashes in `auth_sessions`, rotated on every refresh, and revoked on logout, password change and password reset. A revoked or expired session cannot refresh.
- Passwords are bcrypt hashes and are never selected by a query that returns a user.
- `POST /auth/login` is rate-limited per email, `POST /auth/forgot-password` per address. Reset and invitation links are single-use tokens with an expiry, stored hashed.
- The session response carries the identity the guards use: role, owner flag, effective permissions and the linked employee.

## Permissions

Two roles, `ADMIN` and `EMPLOYEE`, plus three admin permissions that narrow what a non-owner admin may do:

| Permission | Covers |
| --- | --- |
| `VIEW_SALARIES` | Employee salary, payroll preview and export, the payroll run |
| `RUN_PAYROLL` | Running the payroll, generating a single payslip |
| `EDIT_SETTINGS` | Company settings, work locations, holidays |

- The **owner admin** (`isOwnerAdmin`) has all three implicitly and is the only account that can read the audit log, the system status, and grant or remove admin access. Ownership is not a permission, so it can never be handed to another admin.
- Guards run in order: `JwtAuthGuard` (who are you), `RolesGuard` (`@Roles`), `PermissionsGuard` (`@RequirePermissions`), and `OwnerAdminGuard` where ownership is required. A denied permission returns 403 with one message, never a hint about which permission was missing.
- Managers need no role: the reporting line decides who approves a leave request or a correction, and the API resolves the chain from `managerId`.
- Removing an admin's access sets the account back to `EMPLOYEE`, strips the permissions and keeps the account, its password and its employee record; it is blocked for the owner and for the last admin.

## Data models

One collection per model, named after it. Every model carries `createdAt` and `updatedAt`.

| Model | Key fields |
| --- | --- |
| `User` | `email`, `password` (bcrypt, not selected by default), `role`, `permissions`, `isOwnerAdmin`, `invitedAt`, `accessRevoked`, `employeeId` |
| `Employee` | `userId`, `firstName`, `lastName`, `email`, `phone`, `position`, `staffNumber` (unique, case-insensitive), `department`, `joinDate`, `employmentStatus`, `isDeleted`, `managerId`, `canCheckInAnywhere`, `bio` |
| `Salary` | `employeeId`, `basicSalary`, `components[]` (`name`, `kind`, `basis`, `value`) |
| `Attendance` | `employeeId`, `date` (unique per employee), `checkIn`, `checkOut`, `status`, `workingHours`, `dayType`, `checkInLocation`, `checkOutLocation`, `locationFlag`, `autoClosed`, `corrected` |
| `AttendanceCorrection` | `employeeId`, `date`, `type`, `reason`, `evidence`, `approvals[]`, `currentApproverId`, `status`, before and after snapshots |
| `LeaveApplication` | `employeeId`, `type`, `startDate`, `endDate`, `reason`, `status`, `approvals[]`, `currentApproverId`, `cancellation` |
| `LeaveAllowance` | `employeeId`, `year`, `days`, `reason`, `setBy`, unique per employee and year |
| `Payslip` | `employeeId`, `staffNumber`, `month`, `year`, `basicSalary`, `paidBasicSalary`, `paidDays`, `basisDays`, `allowances`, `deductions`, `absenceDeduction`, `latenessDeduction`, `netSalary`, `earningLines[]`, `deductionLines[]`, `source`; unique per employee and month |
| `EmployeeDocument` | `employeeId`, `type`, `title`, `storedName`, `originalName`, `mimeType`, `size`, `uploadedBy` |
| `DocumentFile` | `name`, `data` (the bytes, in their own collection) |
| `Workplace` | `name`, `latitude`, `longitude`, `radiusMeters`, `isActive` |
| `Holiday` | `name`, `date` (unique), `isRecurring` |
| `CompanySettings` | Company name, currency, workday, grace, weekend days, departments, payroll rules, leave rules |
| `AuditLog` | `action`, `actorId`, `actorEmail`, `targetId`, `changes[]`, `createdAt` |
| `Notification` | `userId`, `type`, `title`, `message`, `link`, `readAt` |
| `AuthSession` | `tokenHash`, `userId`, `expiresAt`, `revokedAt`, `userAgent` |
| `PasswordToken` | `userId`, `purpose`, `tokenHash`, `expiresAt` |
| `ImportBatch` | `userId`, rows, status, counts and the errors per row |

Indexes follow the queries: attendance by employee and date (unique), leave by current approver and by approver in the chain, payslips by employee and month (unique), audit by date, notifications by user and read state.

## Leave policy

The rules live in `src/leave/policy/` and read their numbers from `CompanySettings`, so a company can change them without a deploy. The defaults are the statutory ones of the Egyptian Labour Law No. 14 of 2025: article 124 for annual leave (15 days in the first year, 21 from the second, 30 after ten years, pro-rated for a partial year, not before six months of service) and article 128 for casual leave (7 days a year, at most 2 in one request, counted from the annual balance).

- `leave-calendar.ts` decides what a working day is: not a weekend day, not a public holiday. Every day count in the app goes through it.
- `leave-balance.ts` computes the year's entitlement, the carried-in days, taken and pending days, the casual sub-limit and whether annual leave is available yet.
- `findBookingProblem` is the single validation a new request goes through: no working days, an overlap with a booked request, annual leave before the waiting period, a casual request over the per-request limit, or a balance that is too small in any year the request touches. Sick leave is not capped.
- `approval-flow.ts` builds the chain from the reporting line, one step per manager up to the top. Someone with nobody above them opens on a step that waits for an administrator, so nobody approves their own leave. A decision closes the chain at that step or rejects the whole request; an admin can close a waiting chain with one decision, which records who did it.
- Cancelling an approved leave is its own request with its own chain, so the days are only released when the approver agrees.

## Payroll

`POST /payroll/run` takes a month and a year, reads that month's attendance once, prices every eligible employee in memory and writes the payslips in one insert.

1. The month's basis comes from the settings: a fixed 30 days or the month's working days, weekends and holidays excluded.
2. The daily rate is the basic divided by that basis. A joiner is paid from their join date, with the earning lines pro-rated by the same fraction.
3. Absence costs `absencePayDays` days of pay per absent day, lateness follows the company's policy (nothing, a fixed number of days per late day, or the late minutes pro rata), and the salary's own deduction lines come off as they are.
4. Net pay is the paid basic plus the earning lines minus every deduction. Each step is kept as a line with the working in words, so the payslip explains itself.
5. A payslip is unique per employee and month. Running the same month again leaves the existing payslips alone: the payslip is the decided record, not a cache.
6. Deactivated employees, inactive ones and anyone who joined after the month are skipped and listed with the reason in the preview.

`GET /payroll/preview` runs the same arithmetic without writing. `GET /payroll/export` and `GET /payslips/export` produce real xlsx files; `GET /payslips/:id/pdf` generates the payslip PDF server-side.

## Documents

Documents are stored in MongoDB in a collection of their own, under names the service generates; nothing about the uploaded file name is trusted. Only PDF, JPEG and PNG are accepted, checked by MIME type and by the file's own signature bytes, up to 10 MB and 20 documents per employee. In demo mode the limits are 2 MB, 3 per employee and 20 MB in total, and files older than a day are removed. Every upload, download and delete is scoped: an employee reaches their own files, an admin reaches an employee's.

## Background jobs

Inngest drives everything that happens later. The functions are registered in `src/inngest/` and served at `/api/inngest`.

| Function | Trigger | What it does |
| --- | --- | --- |
| `auto-check-out` | event `employee/check-out`, sent on a clock-in | Waits nine hours, emails a reminder if the day is still open, then closes the record at the workday end and notifies the employee |
| `leave-application-reminder` | event `leave/pending` | Waits 24 hours; if the request is still pending, notifies the approver |
| `attendance-reminder-cron` | cron `30 11 * * *` Africa/Cairo | Emails the employees who have not checked in on a working day |
| `absence-marking-cron` | cron `10 0 * * *` Africa/Cairo | Marks the previous working day absent for whoever has no attendance and no approved leave |
| `demo-reset` | cron `0 3 * * *` Africa/Cairo | Rebuilds the demo company from the sample dataset |

The jobs only run when the Inngest keys are set; without them the API works and the scheduled work simply does not fire.

## Demo mode

`DEMO_MODE=true` turns on two accounts under the reserved `demo.example.com` domain, in the same company as the owner's admin. `DemoService.rebuild()` recreates the company from `demo-dataset.ts`: employees, reporting lines, attendance history, leaves, payslips, documents and notifications, dated from today. Accounts that sign in with an email and password are left untouched. Mail to demo addresses is suppressed, reminders are off, uploads are smaller, and the audit log gets a 180-day expiry that a real install removes at boot.

## Seeding and migrations

- `npm run seed` creates the first admin and the settings record; the first admin becomes the owner. `npm run seed:reset` also resets that password and revokes its sessions.
- Two migrations run once per database, in the background after the server is listening, each guarded by a marker document: `one-company-v1` removes what belonged to a second, now merged, company, and `salary-components-v1` turns a salary stored as basic, allowances and deductions into named components.
- `npm run migrate:admin-access` and `npm run migrate:revoked-access` backfill admin access and the revoked-access flag for records that predate them.
- `scripts/migrate-salaries.mjs` is the standalone version of the salary migration, with `--dry-run` and `--cleanup`, for a database you would rather migrate by hand.

## Tests

| Suite | Files | What it covers |
| --- | --- | --- |
| Unit (`npm test`) | 45 | Rules with no I/O: the leave policy and calendar, the approval flow, payroll arithmetic, absence and correction rules, the location check, audit diffs, filters and retention, demo datasets, the payslip PDF and Excel builders, rate limiters, utilities |
| Integration (`npm run test:e2e`) | 46 | The whole app through Supertest against an in-memory MongoDB replica set: auth and sessions, employees and the Excel import, salaries, attendance and locations, corrections, leave and allowances, payroll and payslips, documents, admin access, audit, notifications, the team calendar, demo mode, health and Swagger |

`test/utils/test-app.ts` boots the real `AppModule` with `configureApp`, creates accounts with the permissions a case needs, and runs Inngest steps inline so a delayed function can be asserted without waiting. The replica set is started by `mongodb-memory-server`, so no local MongoDB is needed and the first run downloads its binaries (cached in CI).

## Notes

- Nest 12 packages are ESM-only, so the project is `"type": "module"` and relative imports carry `.js`.
- Employee, salary, leave, payslip, correction, settings, holiday and work-location writes run in a transaction together with their audit entry. Document uploads and payroll runs record their audit entry outside the transaction.
- Attendance days, lateness and "today" are computed in Africa/Cairo on the server, independent of the client clock.
- On Vercel the API is a single function that imports `src/main.ts`; the file starts the app on import rather than behind a `process.argv` check, because the function never runs `node dist/main.js`.
