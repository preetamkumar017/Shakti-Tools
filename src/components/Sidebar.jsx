import React, { useEffect } from 'react';
import { pathFor } from '../seo/pages';
import logoMark from '../assets/brand/logo-mark-96.png';

export const TOOLS_CONFIG = [
  { id: 'dashboard', name: 'Dashboard Overview', icon: '🏠', section: 'main', badge: 'Hub' },
  { id: 'cheque', name: 'Cheque Printer', icon: '🖋️', section: 'banking', badge: '' },
  { id: 'receipt', name: 'Cash Receipt Maker', icon: '💰', section: 'banking', badge: '' },
  { id: 'calculator', name: 'GST & Margin Calc', icon: '🧮', section: 'banking', badge: '' },
  { id: 'converter', name: 'Number Words & Till', icon: '🔤', section: 'banking', badge: '' },
  { id: 'bank-statement', name: 'Bank Statement Converter', icon: '🏦', section: 'banking', badge: 'NEW' },

  { id: 'invoice', name: 'GST Tax Invoice', icon: '🧾', section: 'commercial', badge: '' },
  { id: 'quotation', name: 'Quotation / Estimate', icon: '📋', section: 'commercial', badge: '' },
  { id: 'challan', name: 'Delivery Challan', icon: '🚚', section: 'commercial', badge: '' },
  { id: 'salary', name: 'Salary Slip Maker', icon: '📑', section: 'commercial', badge: '' },

  { id: 'privacy', name: 'Privacy & Your Data', icon: '🔒', section: 'legal' },
  { id: 'terms', name: 'Terms of Use', icon: '📄', section: 'legal' },
  { id: 'about', name: 'About Shakti Tools', icon: 'ℹ️', section: 'legal' },
  { id: 'not-found', name: 'Page not found', icon: '🔎', section: 'hidden' }
];

export const TOOL_COUNT = TOOLS_CONFIG.filter((t) => t.section === 'banking' || t.section === 'commercial').length;

const hrefFor = pathFor;

/** Plain links (keyboard + middle-click work); a normal click is routed in-app. */
function NavLink({ id, active, onSelect, children, ...rest }) {
  return (
    <a
      href={hrefFor(id)}
      className={`nav-item ${active ? 'active' : ''}`}
      aria-current={active ? 'page' : undefined}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        onSelect(id);
      }}
      {...rest}
    >
      {children}
    </a>
  );
}

export default function Sidebar({
  open = false,
  onClose,
  activeTool,
  onSelectTool,
  onScrollToHistory,
  onOpenCalibration
}) {
  const bankingTools = TOOLS_CONFIG.filter(t => t.section === 'banking');
  const commercialTools = TOOLS_CONFIG.filter(t => t.section === 'commercial');

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <aside className={`sidebar print-hide ${open ? 'open' : ''}`} id="sidebar" aria-label="Tools">
      <button type="button" className="sidebar-close btn-icon" onClick={onClose} aria-label="Close menu">✕</button>
      <a href="/" className="sidebar-header" style={{ cursor: 'pointer', textDecoration: 'none', color: 'inherit' }} onClick={(e) => { e.preventDefault(); onSelectTool('dashboard'); }}>
        <img className="brand-logo" src={logoMark} width="44" height="44" alt="" />
        <div className="brand-text">
          <p className="brand-name">Shakti Tools</p>
          <span className="brand-tag">Business Suite</span>
        </div>
      </a>

      <div className="sidebar-content">
        {/* Hub Section */}
        <div className="nav-section">
          <div className="nav-section-title">Suite Hub</div>
          <ul className="nav-list">
            <li>
              <NavLink id="dashboard" active={activeTool === 'dashboard'} onSelect={onSelectTool}>
                <span className="nav-icon" aria-hidden="true">🏠</span>
                <span>Dashboard Overview</span>
                <span className={`nav-badge ${activeTool === 'dashboard' ? 'badge-active' : ''}`}>
                  {TOOL_COUNT} Tools
                </span>
              </NavLink>
            </li>
          </ul>
        </div>
        {/* Banking & Accounts Section */}
        <div className="nav-section">
          <div className="nav-section-title">Banking & Cash Tools</div>
          <ul className="nav-list">
            {bankingTools.map((t) => (
              <li key={t.id}>
                <NavLink id={t.id} active={activeTool === t.id} onSelect={onSelectTool}>
                  <span className="nav-icon" aria-hidden="true">{t.icon}</span>
                  <span>{t.name}</span>
                  {t.badge && (
                    <span className={`nav-badge ${activeTool === t.id ? 'badge-active' : ''}`}>
                      {t.badge}
                    </span>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>

        {/* Commercial & Billing Section */}
        <div className="nav-section">
          <div className="nav-section-title">Billing & Operations</div>
          <ul className="nav-list">
            {commercialTools.map((t) => (
              <li key={t.id}>
                <NavLink id={t.id} active={activeTool === t.id} onSelect={onSelectTool}>
                  <span className="nav-icon" aria-hidden="true">{t.icon}</span>
                  <span>{t.name}</span>
                  {t.badge && (
                    <span className={`nav-badge ${activeTool === t.id ? 'badge-active' : ''}`}>
                      {t.badge}
                    </span>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>

        {/* Cheque Utilities */}
        {activeTool === 'cheque' && (
          <div className="nav-section">
            <div className="nav-section-title">Cheque Utilities</div>
            <ul className="nav-list">
              <li>
                <button type="button" className="nav-item nav-item-button" onClick={onScrollToHistory}>
                  <span className="nav-icon" aria-hidden="true">📜</span>
                  <span>Cheque Register</span>
                </button>
              </li>
              <li>
                <button type="button" className="nav-item nav-item-button" onClick={onOpenCalibration}>
                  <span className="nav-icon" aria-hidden="true">⚙️</span>
                  <span>Printer Calibration</span>
                </button>
              </li>
            </ul>
          </div>
        )}
      </div>

      <div className="sidebar-footer">
        <nav className="sidebar-legal" aria-label="About and legal">
          {[['about', 'About'], ['privacy', 'Privacy'], ['terms', 'Terms']].map(([id, label], i) => (
            <React.Fragment key={id}>
              {i > 0 && <span aria-hidden="true">·</span>}
              <a
                href={pathFor(id)}
                onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); onSelectTool(id); }}
                aria-current={activeTool === id ? 'page' : undefined}
              >
                {label}
              </a>
            </React.Fragment>
          ))}
        </nav>
        <p className="sidebar-copyright">
          © {new Date().getFullYear()}{' '}
          <a href="https://shakticodelabs.com" target="_blank" rel="noopener noreferrer">Shakti Code Labs</a>
        </p>
      </div>
    </aside>
  );
}
