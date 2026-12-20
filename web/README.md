# web

The Next.js app for the Employee Management System: the sign-in pages, the admin and employee areas, the print view for a payslip, and the English and Arabic interface.

- Next.js 16 App Router with Cache Components, React 19, TypeScript, Tailwind CSS 4.
- Data from the NestJS API with TanStack Query and axios, forms with React Hook Form and Zod, charts with Recharts.
- Every page exists twice, at `/en/...` and `/ar/...`; the Arabic pages are laid out right to left.

## Running it

```bash
cd web
printf 'API_URL=http://localhost:4000\n' > .env.local
npm install
npm run dev            # http://localhost:3000
```

`API_URL` is the origin of the NestJS API. Requests to `/api/*` are rewritten to it (`next.config.ts`), so the browser only ever talks to the web origin and the session cookies stay first-party. A production build fails without it.

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server on 3000 |
| `npm run build` / `npm start` | Production build and server |
| `npm run lint` / `npm run typecheck` | ESLint and `tsc --noEmit` |
| `npm test` | Vitest suites: components and library code |
| `npm run e2e` | Playwright against a real API and database |
| `npm run check` | Lint, type-check, unit tests and build |

## App structure

```text
app/
  [locale]/
    layout.tsx            html lang and dir, fonts, metadata, providers
    providers.tsx         TanStack Query client and the locale provider
    (auth)/               login, forgot-password, reset-password, set-password
    (app)/                the signed-in area
      layout.tsx          AppShell: sidebar, mobile header, notifications
      dashboard/          role-aware dashboard
      attendance/         clock in and out, history, corrections
      leave/              balance, requests, approvals
      team-calendar/      month view of who is out
      payslips/           own or every payslip
      settings/           profile, password, company settings, holidays,
                          work locations, team access, system status
      (admin)/            admin-only pages: employees, employees/import,
                          corrections, analytics, audit-log
    (print)/              print layout and print/payslips/[id]
components/               UI grouped by feature, plus shared pieces
  ui/                     Modal, Field, StatCard, DepartmentBars, InfiniteScrollFooter
  i18n/                   LanguageSwitcher, LocaleProvider, locale-aware links
  settings/               the settings sections, including workplaces/
hooks/                    one TanStack Query hook file per resource
lib/                      API client, i18n, formatting, dates, permissions, helpers
types/                    the API's shapes
tests/                    Vitest setup, MSW handlers, component and library suites
e2e/                      Playwright specs, constants and helpers
proxy.ts                  locale in the URL and the optimistic session redirect
```

## Routing

- The first path segment is the language. `proxy.ts` sends a visitor who arrives without one to their last choice (the `ems.locale` cookie) or to the language their browser asks for, so the address bar carries the language before anything renders and a shared `/ar/...` link stays Arabic.
- The signed-in area lives under `(app)`; `(admin)` marks the pages only an admin can open, and `(print)` is the bare layout the payslip print view uses.
- `proxy.ts` also redirects a visitor with no `session_active` cookie to the sign-in page. That check is a redirect, not a guard: the real authorization is the API's, and every query answers 401 when the session is gone.
- `components/i18n/LocaleLink` and `use-locale-router` keep links and `router.replace` calls inside the current language, so navigating never drops a reader back into English.

## Languages and RTL

- `lib/i18n/locale.ts` holds the two languages, the direction of each and the locale tag used for formatting. Arabic formats with `ar-EG-u-nu-latn`, so month names and words are Arabic while numbers stay `0123`.
- The root layout sets `lang` and `dir` from the address, and both languages are generated at build time (`generateStaticParams`), so the first paint is already the right way round. Page titles and descriptions come from the same locale.
- `lib/i18n/messages/en.ts` and `ar.ts` hold the same 1,151 keys. `translate()` fills `{name}` holes and falls back to English for a key a language is missing, so a missing translation never shows a raw key.
- The Arabic font (Cairo) is loaded without preloading and applied only under `html[lang="ar"]`, so an English visit does not download it.
- `LanguageSwitcher` writes the cookie and the `localStorage` copy, then swaps the language segment of the current path.

## Talking to the API

- `lib/api.ts` is one axios instance with `baseURL: "/api"`. A 401 on anything except login and refresh triggers one refresh and a retry of the original request. The refresh is single-flight, and across tabs it goes through `navigator.locks` under a fixed name, so a page with several queries refreshes once.
- `hooks/use-auth.ts` holds the `session` query, which is the single source of truth for who is signed in: role, owner flag, permissions and the linked employee. `RequireAuth` and `AuthRedirect` use it to send people where they belong after sign-in or sign-out.
- Each resource has one hook file (`use-employees`, `use-leaves`, `use-payroll`, `use-documents`, ...) that wraps the endpoints and the query keys. Mutations call `invalidateAppData`, which invalidates every query except the session, so one change refreshes the pages that show it without a manual refetch.
- Lists that paginate by cursor use `use-infinite-list` with `InfiniteScrollFooter`; the API returns a cursor, not a page number.

## Components and conventions

- One folder per feature under `components/`, named after the page it serves. A page file stays thin: it renders the feature view, and the view owns the data and the modals.
- Shared primitives live in `components/ui/`: `Modal`, `Field`, `StatCard`, `DepartmentBars`, `InfiniteScrollFooter`. Shared classes (`btn-primary`, `page-title`, and the rest) are defined in `app/globals.css`.
- Forms use React Hook Form with a Zod schema that mirrors the API's rules, and show the API's own message when the server rejects a value.
- `AdminOnly` and `PermissionNotice` hide what an account cannot do; the API enforces the same thing, so hiding is a courtesy, not the control.
- Components that read client-side data sit under a `Suspense` boundary, which Cache Components needs in order to render the shell first and the data after it.
- The admin pages are checked at a mobile viewport by a Playwright spec that fails on horizontal overflow.

## Environment

| Variable | Required | Purpose |
| --- | --- | --- |
| `API_URL` | yes | Origin of the NestJS API for the `/api/*` rewrite. Required in a production build; defaults to `http://localhost:4000` in development. |

## Tests

| Suite | Files | What it covers |
| --- | --- | --- |
| Component (`npm test`) | 49 | Pages and views with a mocked network: dashboard, employees and the import, attendance and corrections, leave and approvals, payslips and the payroll modal, settings and admin access, notifications, the team calendar, the Arabic variants of the main views, the guards |
| Library (`npm test`) | 21 | Pure helpers: dates, attendance and clock problems, approvals, corrections, documents, downloads, formatting, the locale and translation, permissions, URL tokens |
| End to end (`npm run e2e`) | 19 | The real stack: Playwright starts an in-memory MongoDB, the API on 4100 and this app on 3100, then drives sign-in, the demo, employees and import, leave and approvals, attendance and work locations, payslips, documents, admin access, the audit log, notifications, settings, pagination, Arabic pages and the mobile layout |

Vitest runs in jsdom with Testing Library and MSW for the network, and mocks `next/navigation` so a view can be rendered at any route. `npm run e2e:report` opens the last Playwright report.

## Notes

- `proxy.ts` is the Next 16 replacement for middleware; it runs on the edge before a page renders.
- The print view at `/[locale]/print/payslips/[id]` renders the payslip alone, on the bare layout, so the browser's own print dialog produces a clean page.
- The app has no server-side data fetching of its own: pages are the shell, and the API is the only source of data.
