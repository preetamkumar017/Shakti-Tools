import React from 'react';

export const TOOLS_CONFIG = [
  { id: 'dashboard', name: 'Dashboard Overview', icon: '🏠', section: 'main', badge: 'Hub' },
  { id: 'cheque', name: 'Cheque Printer', icon: '🖋️', section: 'banking', badge: 'v1.0 Pro' },
  { id: 'receipt', name: 'Cash Receipt Maker', icon: '💰', section: 'banking', badge: 'Ready' },
  { id: 'calculator', name: 'GST & Margin Calc', icon: '🧮', section: 'banking', badge: 'Ready' },
  { id: 'converter', name: 'Number Words & Till', icon: '🔤', section: 'banking', badge: 'Ready' },
  { id: 'bank-statement', name: 'Bank Statement Converter', icon: '🏦', section: 'banking', badge: 'NEW' },

  { id: 'invoice', name: 'GST Tax Invoice', icon: '🧾', section: 'commercial', badge: 'Ready' },
  { id: 'quotation', name: 'Quotation / Estimate', icon: '📋', section: 'commercial', badge: 'Ready' },
  { id: 'challan', name: 'Delivery Challan', icon: '🚚', section: 'commercial', badge: 'Ready' },
  { id: 'salary', name: 'Salary Slip Maker', icon: '📑', section: 'commercial', badge: 'Ready' },

  { id: 'privacy', name: 'Privacy & Your Data', icon: '🔒', section: 'legal' },
  { id: 'terms', name: 'Terms of Use', icon: '📄', section: 'legal' }
];

export const TOOL_COUNT = TOOLS_CONFIG.filter((t) => t.section === 'banking' || t.section === 'commercial').length;

const hrefFor = (id) => (id === 'dashboard' ? '#/' : `#/${id}`);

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
  activeTool,
  onSelectTool,
  onScrollToHistory,
  onOpenCalibration
}) {
  const bankingTools = TOOLS_CONFIG.filter(t => t.section === 'banking');
  const commercialTools = TOOLS_CONFIG.filter(t => t.section === 'commercial');

  return (
    <aside className="sidebar print-hide" id="sidebar" aria-label="Tools">
      <a href="#/" className="sidebar-header" style={{ cursor: 'pointer', textDecoration: 'none', color: 'inherit' }} onClick={(e) => { e.preventDefault(); onSelectTool('dashboard'); }}>
        <div className="brand-icon" aria-hidden="true">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="2" y="4" width="20" height="16" rx="2"/>
            <path d="M7 15h0M2 9.5h20M7 9.5v5.5"/>
          </svg>
        </div>
        <div className="brand-text">
          <h1>Shakti Tools</h1>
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
                  <span className={`nav-badge ${activeTool === t.id ? 'badge-active' : ''}`}>
                    {t.badge}
                  </span>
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
                  <span className={`nav-badge ${activeTool === t.id ? 'badge-active' : ''}`}>
                    {t.badge}
                  </span>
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
        <nav className="sidebar-legal" aria-label="Legal">
          <a href="#/privacy" onClick={(e) => { e.preventDefault(); onSelectTool('privacy'); }} aria-current={activeTool === 'privacy' ? 'page' : undefined}>Privacy &amp; your data</a>
          <span aria-hidden="true">·</span>
          <a href="#/terms" onClick={(e) => { e.preventDefault(); onSelectTool('terms'); }} aria-current={activeTool === 'terms' ? 'page' : undefined}>Terms</a>
        </nav>
        <div className="user-mini">
          <div className="user-avatar" aria-hidden="true">ST</div>
          <div className="user-info">
            <p>Admin Workspace</p>
            <span>Shakti Tools Suite</span>
          </div>
        </div>
      </div>
    </aside>
  );
}
