'use client';

import { useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';

import { useRouter } from '@/core/i18n/navigation';

export default function Workbench() {
  const lang = useLocale() === 'en' ? 'en' : 'zh';
  const t = useTranslations('workbench');
  const frame = useRef<HTMLIFrameElement>(null);
  const router = useRouter();
  const [route, setRoute] = useState('');

  useEffect(() => {
    setRoute(window.location.hash);
    function onMessage(event: MessageEvent) {
      if (event.origin !== location.origin || event.source !== frame.current?.contentWindow) return;
      const { type, locale, route } = event.data || {};
      if (type !== 'workbench-locale' || !['en', 'zh'].includes(locale)) return;
      const hash = typeof route === 'string' && /^#[\w/-]+$/.test(route) ? route : '';
      setRoute(hash);
      router.replace('/' + hash, { locale });
    }
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [router]);

  return (
    <iframe
      ref={frame}
      title={t('brand')}
      src={'/ops/index.html?lang=' + lang + route}
      style={{ display: 'block', width: '100%', height: '100dvh', border: 0 }}
    />
  );
}
