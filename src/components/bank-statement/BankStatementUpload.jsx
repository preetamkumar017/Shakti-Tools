import React, { useRef, useState } from 'react';
import { listParsers } from '../../utils/bankStatement/parserRegistry.js';

const MAX_WARN_SIZE = 40 * 1024 * 1024;

export function formatBytes(n) {
  if (!n && n !== 0) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export default function BankStatementUpload({
  file,
  onFileSelected,
  onRemoveFile,
  bankChoice,
  onBankChoice,
  password,
  onPassword,
  needsPassword,
  busy,
  progress,
  stageLabel,
  onProcess
}) {
  const inputRef = useRef(null);
  const [drag, setDrag] = useState(false);
  const [localError, setLocalError] = useState('');
  const parsers = listParsers();

  const accept = (f) => {
    setLocalError('');
    if (!f) return;
    const isPdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
    if (!isPdf) {
      setLocalError(`"${f.name}" is not a PDF file.`);
      return;
    }
    onFileSelected(f);
  };

  const pct = progress && progress.total ? Math.round((progress.page / progress.total) * 100) : busy ? 5 : 0;

  return (
    <div className="card">
      <div className="card-header">
        <div className="card-title">📤 1. Upload Bank Statement PDF</div>
        <span className="bs-pill neutral">Processed locally · nothing uploaded</span>
      </div>
      <div className="card-body">
        {!file ? (
          <div
            className={`bs-dropzone ${drag ? 'drag' : ''}`}
            role="button"
            tabIndex={0}
            onClick={() => inputRef.current?.click()}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inputRef.current?.click(); } }}
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); accept(e.dataTransfer.files?.[0]); }}
          >
            <div className="bs-dropzone-icon">🏦</div>
            <p><strong>Drag & drop</strong> your bank statement PDF here, or <strong>click to browse</strong></p>
            <p style={{ fontSize: '11.5px', marginTop: '4px' }}>Text-based e-statement PDFs only (scanned PDFs are not supported yet)</p>
          </div>
        ) : (
          <div className="bs-file-chip">
            <div style={{ minWidth: 0 }}>
              <div className="bs-file-name">📄 {file.name}</div>
              <div className="bs-file-size">{formatBytes(file.size)}{file.size > MAX_WARN_SIZE ? ' · large file, processing may be slow' : ''}</div>
            </div>
            <button className="btn btn-secondary btn-sm" onClick={onRemoveFile} disabled={busy}>✕ Remove</button>
          </div>
        )}
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          style={{ display: 'none' }}
          onChange={(e) => { accept(e.target.files?.[0]); e.target.value = ''; }}
        />
        {localError && <div className="bs-notice error">{localError}</div>}

        <div className="form-grid-2">
          <div className="form-group">
            <label className="form-label" htmlFor="bs-bank">Bank</label>
            <select id="bs-bank" className="form-input" value={bankChoice} onChange={(e) => onBankChoice(e.target.value)} disabled={busy}>
              <option value="auto">🔍 Auto-detect bank</option>
              {parsers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.bankName}{p.verified ? '' : ' — unverified'}
                </option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="bs-password">PDF Password {needsPassword ? '(required)' : '(if protected)'}</label>
            <input
              id="bs-password"
              type="password"
              className="form-input"
              autoComplete="off"
              value={password}
              onChange={(e) => onPassword(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && file && !busy) onProcess(); }}
              placeholder={needsPassword ? 'Enter statement password' : 'Leave blank if not protected'}
              disabled={busy}
              style={needsPassword ? { borderColor: 'var(--accent-amber)' } : undefined}
            />
            <span className="field-hint">Used once to open the file. Never saved.</span>
          </div>
        </div>

        {busy && (
          <div>
            <div className="bs-progress"><div style={{ width: `${pct}%` }} /></div>
            <div className="field-hint" style={{ marginTop: '6px' }}>{stageLabel}</div>
          </div>
        )}

        <button className="btn btn-primary" style={{ justifyContent: 'center' }} onClick={onProcess} disabled={!file || busy}>
          {busy ? '⏳ Processing…' : needsPassword ? '🔓 Unlock & Process Statement' : '⚙️ Process Statement'}
        </button>
      </div>
    </div>
  );
}
