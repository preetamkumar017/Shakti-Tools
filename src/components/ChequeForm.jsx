import React from 'react';

export default function ChequeForm({
  formData,
  onChange,
  activeBankName,
  wordsPreview,
  errors = {},
  warnings = []
}) {
  const fieldError = (key) =>
    errors[key] ? (
      <p className="field-error" id={`err-${key}`} role="alert">{errors[key]}</p>
    ) : null;
  const describedBy = (key) => (errors[key] ? `err-${key}` : undefined);

  return (
    <section className="card print-hide">
      <div className="card-header">
        <div className="card-title">
          <span>✍️</span> Cheque Details
        </div>
        <span className="dimension-badge">{activeBankName}</span>
      </div>

      <div className="card-body">
        {/* Cheque No & Date */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <div className="form-group">
            <label className="form-label" htmlFor="input-cheque-no">Cheque Number</label>
            <input
              type="text"
              id="input-cheque-no"
              className="form-input"
              placeholder="e.g. 000124"
              inputMode="numeric"
              maxLength={6}
              value={formData.chequeNo}
              onChange={(e) => onChange('chequeNo', e.target.value.replace(/\D/g, ''))}
            />
          </div>
          <div className="form-group">
            <div className="form-label-row">
              <label className="form-label" htmlFor="input-date">Cheque Date</label>
              <span className="field-hint">DD/MM/YYYY</span>
            </div>
            <input
              type="date"
              id="input-date"
              className="form-input"
              value={formData.date}
              onChange={(e) => onChange('date', e.target.value)}
              aria-invalid={!!errors.date}
              aria-describedby={describedBy('date')}
            />
            {fieldError('date')}
          </div>
        </div>

        {/* Payee Name */}
        <div className="form-group">
          <div className="form-label-row">
            <label className="form-label" htmlFor="input-payee">Payee Name</label>
            <span className="field-hint">Security Stars (***) Auto-applied</span>
          </div>
          <div className="input-with-icon">
            <span className="input-icon-left">👤</span>
            <input
              type="text"
              id="input-payee"
              className="form-input"
              placeholder="e.g. M/S HINDUSTAN SUPPLIERS"
              value={formData.payee}
              onChange={(e) => onChange('payee', e.target.value)}
              aria-invalid={!!errors.payee}
              aria-describedby={describedBy('payee')}
            />
          </div>
          {fieldError('payee')}
        </div>

        {/* Amount in Figures */}
        <div className="form-group">
          <div className="form-label-row">
            <label className="form-label" htmlFor="input-amount">Amount (in Figures ₹)</label>
            <span className="field-hint">Auto Indian formatting</span>
          </div>
          <div className="input-with-icon">
            <span className="input-icon-left">₹</span>
            <input
              type="number"
              id="input-amount"
              className="form-input"
              placeholder="e.g. 125450"
              value={formData.amount}
              onChange={(e) => onChange('amount', e.target.value)}
              min="0.01"
              max="999999999.99"
              step="0.01"
              aria-invalid={!!errors.amount}
              aria-describedby={describedBy('amount')}
            />
          </div>
          {fieldError('amount')}
        </div>

        {/* Auto-generated Amount in Words */}
        <div className="words-output-box">
          <div className="words-style-row">
            <label htmlFor="input-words-style" className="words-label">Words style:</label>
            <select
              id="input-words-style"
              className="form-input words-style-select"
              value={formData.wordsStyle || 'suffix'}
              onChange={(e) => onChange('wordsStyle', e.target.value)}
            >
              <option value="suffix">One Lakh … Rupees Only</option>
              <option value="prefix">Rupees One Lakh … Only (bank style)</option>
            </select>
          </div>
          <div className="words-label">Amount in Words (Auto-Converted):</div>
          <div className="words-preview">
            {wordsPreview ? `*** ${wordsPreview} ***` : 'Enter a valid amount to see conversion'}
          </div>
        </div>

        {warnings.length > 0 && (
          <div className="field-warning-box" role="status">
            {warnings.map((w) => <p key={w}>⚠️ {w}</p>)}
          </div>
        )}

        {/* Security Crossings & Bearer Toggles */}
        <div className="toggle-row">
          <div className="toggle-info">
            <h4>A/C PAYEE ONLY Crossing</h4>
            <p>Stamp double diagonal lines on top-left</p>
          </div>
          <label className="switch">
            <input
              type="checkbox"
              aria-label="A/C Payee Only crossing"
              checked={formData.acPayee}
              onChange={(e) => onChange('acPayee', e.target.checked)}
            />
            <span className="slider"></span>
          </label>
        </div>

        <div className="toggle-row">
          <div className="toggle-info">
            <h4>Strike &lsquo;OR BEARER&rsquo;</h4>
            <p>Draw line over &lsquo;Or Bearer&rsquo; to enforce order payment</p>
          </div>
          <label className="switch">
            <input
              type="checkbox"
              aria-label="Strike Or Bearer"
              checked={formData.strikeBearer}
              onChange={(e) => onChange('strikeBearer', e.target.checked)}
            />
            <span className="slider"></span>
          </label>
        </div>

        <div className="toggle-row">
          <div className="toggle-info">
            <h4>NOT NEGOTIABLE Label</h4>
            <p>Add not-negotiable restriction to stamp</p>
          </div>
          <label className="switch">
            <input
              type="checkbox"
              aria-label="Not Negotiable label"
              checked={formData.notNegotiable}
              onChange={(e) => onChange('notNegotiable', e.target.checked)}
            />
            <span className="slider"></span>
          </label>
        </div>

        {/* Signatory / Company Name */}
        <div className="form-group">
          <label className="form-label" htmlFor="input-signatory">Signatory / Entity Name</label>
          <input
            type="text"
            id="input-signatory"
            className="form-input"
            placeholder="For YOUR COMPANY NAME"
            value={formData.signatoryText}
            onChange={(e) => onChange('signatoryText', e.target.value)}
          />
        </div>
      </div>
    </section>
  );
}
