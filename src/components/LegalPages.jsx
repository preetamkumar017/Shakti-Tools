import React from 'react';
import { useConfirm, useToast } from './ui/FeedbackProvider';
import { clearAllAppData } from '../utils/safeStorage';
import { PAGES, SITE, pathFor } from '../seo/pages';
import { navigate } from '../utils/router';

/*
 * DRAFT legal text — written to describe how this app actually works (everything runs in
 * the browser, no accounts, no uploads). Have it reviewed before relying on it, and fill in
 * the contact details below.
 */
const LAST_UPDATED = '29 November 2026';
const CONTACT = 'shakticodelabs@gmail.com';

function Page({ title, children, showUpdated = true }) {
  return (
    <article className="legal-page">
      <h2>{title}</h2>
      {showUpdated && <p className="legal-updated">Last updated: {LAST_UPDATED}</p>}
      {children}
    </article>
  );
}

export function PrivacyPage({ onDataCleared }) {
  const confirm = useConfirm();
  const toast = useToast();

  const clearEverything = async () => {
    const ok = await confirm({
      title: 'Delete all saved data?',
      message: [
        'This deletes everything Shakti Tools has saved in this browser: invoices, quotations, challans, receipts, salary slips, cheque register, bank presets, bank-statement history and settings.',
        'This cannot be undone.'
      ],
      confirmLabel: 'Delete everything',
      danger: true
    });
    if (!ok) return;
    const n = clearAllAppData();
    onDataCleared?.();
    toast(n ? `Deleted ${n} saved item(s) from this browser.` : 'Nothing was saved in this browser.', 'info');
  };

  return (
    <Page title="Privacy & Your Data">
      <h3>The short version</h3>
      <ul>
        <li><strong>Everything runs in your browser.</strong> There are no accounts and no server that receives your documents.</li>
        <li><strong>Nothing you type or upload is sent to us.</strong> Bank statement PDFs are read on your device and never uploaded. PDF passwords are used once and never stored.</li>
        <li><strong>Your work is saved only in this browser</strong> (localStorage), so it is still there next time. It is <em>not encrypted</em> and is visible to anyone using this browser profile.</li>
      </ul>

      <h3>What is saved on your device</h3>
      <p>
        Details you enter in the invoice, quotation, challan, receipt and salary-slip tools (which may include names, addresses,
        GSTIN, PAN, UAN, bank account numbers and salaries), the cheque register, your bank layout presets, your theme, and
        bank-statement conversions (transactions and a masked account number — not the PDF, not your name).
      </p>
      <p>
        Your browser also keeps a copy of the app&apos;s own files (code, fonts, icons — none of your data) so the tools load
        fast and work offline.
      </p>

      <h3>Third parties</h3>
      <p>
        The website is hosted on Hostinger, which, like any web host, processes your IP address and browser details to serve
        the pages (server logs). We do not use analytics, advertising or tracking cookies. Fonts are served from this website.
      </p>
      <p>
        The <strong>Share</strong> button opens WhatsApp or LinkedIn only when you click it, and only sends them the link to the
        tool — never your data.
      </p>

      <h3>Your rights (DPDP Act, 2023)</h3>
      <p>
        Because your documents never leave your device, we do not hold personal data about you beyond normal hosting logs.
        You stay in full control: you can delete any tool&apos;s data with its <strong>Clear</strong> button, or everything at once below.
        Questions or grievances: {CONTACT}.
      </p>

      <h3>Delete all saved data</h3>
      <p>Use this on shared or office computers when you are done.</p>
      <button type="button" className="btn btn-danger" onClick={clearEverything}>
        🧹 Delete all data saved by Shakti Tools in this browser
      </button>
    </Page>
  );
}

export function TermsPage() {
  return (
    <Page title="Terms of Use">
      <h3>Use of the tools</h3>
      <p>
        Shakti Tools is provided free of charge, as is, to help you prepare cheques, invoices, receipts, salary slips,
        quotations, delivery challans and bank-statement exports. You are responsible for the documents you create and for
        checking them before you print, sign, file or send them.
      </p>

      <h3>Not professional advice</h3>
      <p>
        GST rates, state codes, tax calculations and number-to-words conversion follow the rules described in the app as of the
        date above. Tax rules change — confirm rates and formats with your accountant or the official CBIC / GST portal sources.
        Nothing in this app is tax, legal or financial advice.
      </p>

      <h3>Cheque printing</h3>
      <p>
        Always print a test sheet on plain paper first and check the preview. Bank cheque layouts and printers differ; we are
        not liable for misprinted or rejected cheques.
      </p>

      <h3>Bank statement converter &amp; Tally export</h3>
      <p>
        Extracted transactions are checked against the statement balances, but you must review them before use. The TallyPrime
        XML export is a <strong>beta</strong> feature — import it into a test company first.
      </p>

      <h3>Liability</h3>
      <p>
        To the extent permitted by law, we are not liable for any loss arising from the use of these tools, including errors in
        generated documents or loss of data saved in your browser (export or print anything you need to keep).
      </p>

      <h3>Contact</h3>
      <p>{CONTACT}</p>
    </Page>
  );
}

export function AboutPage() {
  const tools = PAGES.filter((p) => !['dashboard', 'about', 'privacy', 'terms'].includes(p.id));
  const mail = `mailto:${CONTACT}?subject=${encodeURIComponent('Shakti Tools feedback')}`;
  return (
    <Page title="About Shakti Tools" showUpdated={false}>
      <p>
        <strong>Shakti Tools</strong> is a free set of everyday business and banking tools for Indian shops, MSMEs,
        accountants and offices, built by{' '}
        <a href={SITE.org.url} target="_blank" rel="noopener noreferrer">{SITE.org.name}</a>.
      </p>
      <p>
        Everything runs inside your browser: there is no sign-up, nothing you type or upload is sent to a server, and the
        tools keep working offline after your first visit.
      </p>

      <h3>The tools</h3>
      <ul className="about-tools">
        {tools.map((t) => (
          <li key={t.id}>
            <a href={pathFor(t.id)} onClick={(e) => { e.preventDefault(); navigate(t.id); window.dispatchEvent(new PopStateEvent('popstate')); }}>
              {t.ogTitle}
            </a>
          </li>
        ))}
      </ul>

      <h3>Feedback &amp; contact</h3>
      <p>
        Found a bug, need your bank&apos;s cheque layout, or want a new tool? Email{' '}
        <a href={mail}>{CONTACT}</a> — screenshots help. Please don&apos;t send bank statements or other personal documents.
      </p>
      <p>
        <a className="btn btn-primary" href={mail}>✉️ Send feedback</a>
      </p>

      <h3>Who we are</h3>
      <p>
        {SITE.org.name} builds SaaS products, mobile apps and business software. Visit{' '}
        <a href={SITE.org.url} target="_blank" rel="noopener noreferrer">{SITE.org.url.replace('https://', '')}</a>.
      </p>
    </Page>
  );
}

export function NotFoundPage({ onHome }) {
  return (
    <div className="not-found">
      <h2>Page not found</h2>
      <p>This link does not match any tool. It may have been typed incorrectly or the page has moved.</p>
      <button type="button" className="btn btn-primary" onClick={onHome}>🏠 Go to all tools</button>
    </div>
  );
}
