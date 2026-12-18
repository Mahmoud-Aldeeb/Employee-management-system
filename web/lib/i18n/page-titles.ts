import type { Locale } from './locale';

/**
 * The word each page puts in the browser tab, in both languages. The tab is the
 * first thing a reader sees, so an Arabic reader gets an Arabic word there and
 * not the English one the page happens to be named after.
 */
export const PAGE_TITLES: Record<string, string> = {
  'Payslip': 'كشف مرتب',
  'Settings': 'الإعدادات',
  'Leave Management': 'الإجازات',
  'Notifications': 'الإشعارات',
  'Dashboard': 'الرئيسية',
  'Team Calendar': 'تقويم الفريق',
  'Payslips': 'كشوف المرتب',
  'Attendance Corrections': 'تصحيحات الحضور',
  'Employees': 'الموظفون',
  'Import employees': 'استيراد الموظفين',
  'Audit Log': 'سجل النشاط',
  'Analytics': 'التحليلات',
  'Attendance': 'الحضور',
  'Set your password': 'تعيين كلمة المرور',
  'Forgot password': 'نسيت كلمة المرور',
  'Sign in': 'تسجيل الدخول',
  'Reset password': 'إعادة تعيين كلمة المرور',
};

export function pageTitle(locale: Locale | string, english: string): string {
  const arabic = PAGE_TITLES[english];
  return locale === 'ar' && arabic ? arabic : english;
}
