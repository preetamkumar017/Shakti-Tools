import React from 'react';
import { findPage } from '../seo/pages';

/**
 * "About this tool" + how-to + FAQ under each tool. The same text is pre-rendered into
 * the static HTML for search engines (scripts/prerender.mjs), so users and crawlers see
 * the same content.
 */
export default function ToolInfo({ pageId }) {
  const page = findPage(pageId);
  if (!page || !page.intro) return null;

  return (
    <section className="tool-info print-hide" aria-labelledby="tool-info-title">
      <h2 id="tool-info-title">{pageId === 'dashboard' ? 'About Shakti Tools' : 'About this tool'}</h2>
      <p className="tool-info-intro">{page.intro}</p>

      {page.steps?.length > 0 && (
        <>
          <h3>How to use it</h3>
          <ol className="tool-info-steps">
            {page.steps.map((s) => <li key={s}>{s}</li>)}
          </ol>
        </>
      )}

      {page.faqs?.length > 0 && (
        <>
          <h3>Frequently asked questions</h3>
          <div className="tool-info-faq">
            {page.faqs.map((f) => (
              <details key={f.q}>
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
