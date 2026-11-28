import React from 'react';
import { useConfirm, useToast } from './ui/FeedbackProvider';
import { clearAllAppData } from '../utils/safeStorage';

/*
 * DRAFT legal text — written to describe how this app actually works (everything runs in
 * the browser, no accounts, no uploads). Have it reviewed before relying on it, and fill in
 * the contact details marked [ ].
 */
const LAST_UPDATED = '28 November 2026';
const CONTACT = '[your contact email]';

function Page({ title, children }) {
  return (
    <article className="legal-page">
      <h2>{title}</h2>
      <p className="legal-updated">Last updated: {LAST_UPDATED}</p>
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

      <h3>Third parties</h3>
      <p>
        The website is hosted on Hostinger, which, like any web host, processes your IP address and browser details to serve
        the pages (server logs). We do not use analytics, advertising or tracking cookies. Fonts are served from this website.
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
