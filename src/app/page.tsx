import { redirect } from 'next/navigation';
import Script from 'next/script';
import { requireSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function FreightDeskPage() {
  const session = await requireSession();
  if (!session) {
    redirect('/login');
  }

  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <div id="shell">
        <aside id="sidebar" />
        <div className="workspace">
          <header id="top" />
          <main id="main" tabIndex={-1} />
        </div>
      </div>
      <dialog id="modal" />
      <div id="toast" role="status" aria-live="polite" />
      <div id="print-root" />
      <Script src="/js/data.js" strategy="afterInteractive" />
      <Script src="/js/ui.js" strategy="afterInteractive" />
      <Script src="/js/billing.js" strategy="afterInteractive" />
      <Script src="/js/app.js" strategy="afterInteractive" />
    </>
  );
}
