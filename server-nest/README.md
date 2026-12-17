# Server

NestJS 12 REST API for the Employee Management System.

## Scripts

| Command                                | Description                                                                                       |
| -------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `npm run start:dev`                    | Watch mode                                                                                        |
| `npm run build` / `npm run start:prod` | Production build and server                                                                       |
| `npm run seed`                         | Create the admin user (`ADMIN_EMAIL`, `ADMIN_PASSWORD`); `npm run seed:reset` resets its password |
| `npm test` / `npm run test:e2e`        | Unit and API integration tests; the API suite uses an in-memory MongoDB replica set               |
| `npm run typecheck`                    | Type-check without emitting (`nest build` does not type-check, but Vercel does)                   |
| `npm run check`                        | Lint, type-check, API tests and build, the same gate used before every push                       |

## Modules

`auth` · `users` · `sessions` · `employees` · `salaries` · `profile` · `attendance` · `leave` · `payslips` · `payroll` · `documents` · `dashboard` · `analytics` · `audit` · `notifications` · `workplaces` · `admin-access` · `company-settings` · `holidays` · `demo` · `maintenance` · `inngest` · `mail` · `health` · `docs`

## Endpoints

| Area             | Endpoints                                                                                                                                                                                                                                         | Access                                                                                                            |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Auth             | `POST /api/auth/login`, `/refresh`, `/logout`, `/forgot-password`, `/reset-password`, `/change-password`, `GET /api/auth/session`                                                                                                                 | public / signed in                                                                                                |
| Employees        | `GET`, `POST /api/employees`, `POST /api/employees/:id/invite`, `PUT`, `DELETE /api/employees/:id`, `GET /api/employees/directory`, `GET /api/employees/:id/salary`                                                                               | admin; the salary route needs the view salaries permission                                                        |
| Profile          | `GET`, `POST /api/profile`, `GET /api/profile/salary`                                                                                                                                                                                             | signed in                                                                                                         |
| Attendance       | `POST /api/attendance` (clock in/out, the device location is required to clock in when work locations are active), `GET /api/attendance`, `GET /api/attendance/policy`                                                                            | employee                                                                                                          |
| Corrections      | `POST`, `GET /api/attendance/corrections`, `GET /api/attendance/corrections/approvals`, `PATCH /api/attendance/corrections/:id`, `GET /api/attendance/corrections/all`                                                                            | employee; the request waits for its approver, `/all` is admin read-only                                           |
| Work locations   | `GET`, `POST /api/workplaces`, `PUT`, `DELETE /api/workplaces/:id`                                                                                                                                                                                | admin; the writes need the edit settings permission                                                               |
| Leave            | `POST`, `GET /api/leave`, `GET /api/leave/balance`, `GET /api/leave/approvers`, `GET /api/leave/approvals`, `POST /api/leave/:id/withdraw`, `POST /api/leave/:id/cancellation`, `PATCH /api/leave/:id/cancellation`, `PATCH /api/leave/:id`       | signed in; the request waits for the approver in the reporting line, and admins read every leave without deciding |
| Team calendar    | `GET /api/leave/calendar?month=YYYY-MM&department=`                                                                                                                                                                                               | signed in                                                                                                         |
| Payslips         | `GET /api/payslips`, `GET /api/payslips/export`, `GET /api/payslips/:id`, `GET /api/payslips/:id/pdf`, `POST /api/payslips`                                                                                                                       | owner or admin; creating one needs the run payroll permission                                                     |
| Payroll          | `GET /api/payroll/preview`, `GET /api/payroll/export`, `POST /api/payroll/run`                                                                                                                                                                    | admin with the view salaries permission; the run also needs run payroll                                           |
| Company settings | `GET`, `PUT /api/company-settings`                                                                                                                                                                                                                | signed in / admin with the edit settings permission                                                               |
| Holidays         | `GET /api/holidays`, `POST`, `PUT`, `DELETE /api/holidays/:id`                                                                                                                                                                                    | signed in / admin with the edit settings permission                                                               |
| Documents        | `GET /api/documents/mine`, `GET /api/documents/mine/:documentId/file`, `GET`, `POST /api/employees/:employeeId/documents`, `GET /api/employees/:employeeId/documents/:documentId/file`, `DELETE /api/employees/:employeeId/documents/:documentId` | employee for their own files; admin for an employee's                                                             |
| Admin access     | `GET`, `POST /api/admin-access/admins`, `PATCH /api/admin-access/admins/:id/permissions`, `POST /api/admin-access/admins/:id/employee`, `DELETE /api/admin-access/admins/:id`                                                                     | the owner admin                                                                                                   |
| Notifications    | `GET /api/notifications`, `GET /api/notifications/unread-count`, `POST /api/notifications/read-all`, `PATCH /api/notifications/:id/read`                                                                                                          | signed in                                                                                                         |
| Dashboard        | `GET /api/dashboard`                                                                                                                                                                                                                              | signed in                                                                                                         |
| Analytics        | `GET /api/analytics`                                                                                                                                                                                                                              | admin                                                                                                             |
| Jobs             | `/api/inngest`                                                                                                                                                                                                                                    | Inngest                                                                                                           |
| Audit            | `GET /api/audit-logs?action=&search=&from=&to=&page=&limit=`                                                                                                                                                                                      | owner admin                                                                                                       |
| Demo             | `GET /api/demo/status`, `POST /api/demo/login`                                                                                                                                                                                                    | public (login needs `DEMO_MODE`)                                                                                  |
| Health           | `GET /api/health`                                                                                                                                                                                                                                 | public                                                                                                            |
| Docs             | `GET /api/docs` (Swagger UI)                                                                                                                                                                                                                      | public                                                                                                            |

## Security

- httpOnly cookies; refresh tokens stored as SHA-256 hashes, rotated and revoked on logout and password change
- bcrypt password hashing, Helmet, DTO validation with unknown fields rejected
- Role guard on admin routes and a permission guard for the narrower admin permissions (`VIEW_SALARIES`, `RUN_PAYROLL`, `EDIT_SETTINGS`); payslips are owner-only
- Login rate limit per email (`express-rate-limit`)
- Audit entries never contain a password or secret: only an allow-list of fields is compared, and they expire after 180 days

## Notes

- Nest 12 packages are ESM-only (`"type": "module"`, imports end with `.js`).
- Employee, salary, leave, payslip, correction, company settings, holiday and work location writes run in MongoDB transactions together with their audit entry, so a replica set is required. Document uploads and payroll runs record their audit entry outside the transaction.
- Deployed on Vercel (zero-config NestJS). Environment variables are listed in the root README.
