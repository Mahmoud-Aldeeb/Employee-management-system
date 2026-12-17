export type DemoRole = 'admin' | 'employee';

/**
 * The accounts the nightly rebuild owns. They belong to the company like every
 * other account, but their addresses are reserved: nothing is ever mailed to
 * them, and the rebuild recreates them from the sample data.
 */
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
