import type { Metadata } from 'next';
import { pageTitle } from '@/lib/i18n/page-titles';
import LoginLanding from '@/components/LoginLanding';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return { title: pageTitle(locale, 'Sign in') };
}

export default function LoginPage() {
  return <LoginLanding />;
}