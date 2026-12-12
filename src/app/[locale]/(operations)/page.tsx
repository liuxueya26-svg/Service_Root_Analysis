import { getTranslations } from 'next-intl/server';

import Workbench from '@/shared/attribution/workbench';
import { getMetadata } from '@/shared/lib/seo';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const lang = locale === 'en' ? 'en' : 'zh';
  const t = await getTranslations({ locale, namespace: 'workbench' });
  const metadata = await getMetadata({
    title: t('title'),
    description: t('description'),
    appName: t('brand'),
    imageUrl: '/ops/share-' + lang + '.png',
  })({ params });
  return {
    ...metadata,
    applicationName: t('brand'),
    manifest: '/ops/' + lang + '.webmanifest',
    icons: { icon: '/favicon.ico', apple: '/ops/mark.png' },
  };
}

export default function Page() {
  return <Workbench />;
}
