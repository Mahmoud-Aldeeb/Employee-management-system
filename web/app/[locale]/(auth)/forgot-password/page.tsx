import type { Metadata } from 'next';
import { pageTitle } from '@/lib/i18n/page-titles';
import ForgotPasswordForm from '@/components/auth/ForgotPasswordForm';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return { title: pageTitle(locale, 'Forgot password') };
}

export default function ForgotPasswordPage() {
  return <ForgotPasswordForm />;
}