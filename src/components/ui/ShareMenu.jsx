import React, { useEffect, useRef, useState } from 'react';
import { SITE, findPage, pathFor } from '../../seo/pages';
import { useToast } from './FeedbackProvider';

/**
 * Share the current tool: the phone's native share sheet when available,
 * otherwise a small menu with WhatsApp and Copy link.
 */
export default function ShareMenu({ pageId }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const toast = useToast();

  const page = findPage(pageId) || findPage('dashboard');
  const url = SITE.url + pathFor(page.id);
  const text = `${page.title.split(' | ')[0]} — free, works in your browser`;

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const onShare = async () => {
    if (navigator.share && window.matchMedia?.('(pointer: coarse)').matches) {
      try {
        await navigator.share({ title: page.title, text, url });
      } catch {
        /* user cancelled */
      }
      return;
    }
    setOpen((o) => !o);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast('Link copied.');
    } catch {
      toast(`Copy this link: ${url}`, 'info');
    }
    setOpen(false);
  };

  return (
    <div className="share-menu" ref={ref}>
      <button type="button" className="btn-icon" onClick={onShare} aria-haspopup="menu" aria-expanded={open} title="Share this tool" aria-label="Share this tool">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" />
          <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
        </svg>
      </button>
      {open && (
        <div className="share-popover" role="menu">
          <a role="menuitem" href={`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)}>
            <span aria-hidden="true">💬</span> Share on WhatsApp
          </a>
          <a role="menuitem" href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)}>
            <span aria-hidden="true">💼</span> Share on LinkedIn
          </a>
          <button role="menuitem" type="button" onClick={copy}>
            <span aria-hidden="true">🔗</span> Copy link
          </button>
        </div>
      )}
    </div>
  );
}
