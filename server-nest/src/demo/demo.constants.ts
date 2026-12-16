export type DemoRole = 'admin' | 'employee';

export const DEMO_EMAIL_DOMAIN = 'demo.example.com';
export const DEMO_ADMIN_EMAIL = `admin@${DEMO_EMAIL_DOMAIN}`;
export const DEMO_EMPLOYEE_EMAIL = `salma.farouk@${DEMO_EMAIL_DOMAIN}`;
export const DEMO_EMAIL_PATTERN = new RegExp(
  `@${DEMO_EMAIL_DOMAIN.replaceAll('.', '\\.')}$`,
  'i',
);

export function isDemoEmail(email: string) {
  return email.toLowerCase().endsWith(`@${DEMO_EMAIL_DOMAIN}`);
}

/**
 * The company a viewer belongs to, in the two forms the collections split on:
 * the `isDemo` flag for the records that carry it, and the account-email
 * condition for the ones that name the company by email. The real side is
 * `$not` and not `$ne`, which compares the pattern as a value instead of
 * matching it.
 */
export function demoScope(viewerEmail: string) {
  const isDemo = isDemoEmail(viewerEmail);
  return {
    isDemo,
    email: isDemo ? DEMO_EMAIL_PATTERN : { $not: DEMO_EMAIL_PATTERN },
  };
}
