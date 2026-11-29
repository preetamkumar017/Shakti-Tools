import React from 'react';
import { clearAllAppData } from '../utils/safeStorage.js';

/**
 * Last-resort crash screen. "Reload" alone can loop when the crash comes from saved
 * data, so a second button clears this app's saved data (all tools) and reloads.
 */
export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, confirmClear: false };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    // Local only: nothing is sent anywhere (see Privacy page).
    console.error('Shakti Tools Error Boundary caught:', error, errorInfo);
    // A tool's code file could not be loaded — usually a new version was deployed while this
    // tab was open, or the network dropped. Reload once to get the current files.
    const msg = String(error?.message || '');
    if (/dynamically imported module|Importing a module script failed|error loading dynamically imported/i.test(msg)) {
      let reloaded = false;
      try {
        reloaded = sessionStorage.getItem('shakti_chunk_reload') === '1';
        sessionStorage.setItem('shakti_chunk_reload', '1');
      } catch {
        /* storage blocked: still try once */
      }
      if (!reloaded) window.location.reload();
    }
  }

  componentDidMount() {
    // The app started fine, so a future chunk error may reload again.
    window.setTimeout(() => {
      try { sessionStorage.removeItem('shakti_chunk_reload'); } catch { /* ignore */ }
    }, 10000);
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    const btn = {
      color: '#ffffff',
      border: 'none',
      padding: '10px 20px',
      borderRadius: '8px',
      fontWeight: '600',
      cursor: 'pointer'
    };

    return (
      <div
        role="alert"
        style={{
          minHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#0b0f19',
          color: '#f3f4f6',
          fontFamily: 'sans-serif',
          padding: '20px',
          textAlign: 'center',
          gap: '12px'
        }}
      >
        <h2 style={{ fontSize: '24px', color: '#f43f5e' }}>⚠️ Kuch temporary error aaya hai</h2>
        <p style={{ color: '#9ca3af', maxWidth: '520px' }}>
          Something went wrong. Try reloading first. If the same error comes back, saved data in this
          browser may be damaged — clearing it will fix the app.
        </p>
        <p style={{ color: '#6b7280', fontSize: '12px', maxWidth: '520px' }}>
          {this.state.error?.message || 'Unexpected application error.'}
        </p>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'center' }}>
          <button type="button" onClick={() => window.location.reload()} style={{ ...btn, background: '#3b82f6' }}>
            🔄 Reload App
          </button>
          {!this.state.confirmClear ? (
            <button type="button" onClick={() => this.setState({ confirmClear: true })} style={{ ...btn, background: '#374151' }}>
              🧹 Clear saved data…
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                clearAllAppData();
                window.location.reload();
              }}
              style={{ ...btn, background: '#e11d48' }}
            >
              Yes, delete all saved invoices, slips, presets &amp; history, then reload
            </button>
          )}
        </div>
      </div>
    );
  }
}
