import type { Metadata } from 'next';
import { pageTitle } from '@/lib/i18n/page-titles';
import ResetPasswordForm from '@/components/auth/ResetPasswordForm';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return { title: pageTitle(locale, 'Reset password') };
}

export default function ResetPasswordPage() {
  return <ResetPasswordForm mode="reset" />;
}