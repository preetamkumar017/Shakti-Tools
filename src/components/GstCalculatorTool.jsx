import React, { useState } from 'react';
import { addGst, removeGst, formatPaise, parseAmount, roundHalfUp, GST_SLABS, GST_LEGACY_RATES } from '../utils/gstMath';
import { useToast } from './ui/FeedbackProvider';

export default function GstCalculatorTool() {
  const [calcType, setCalcType] = useState('add'); // 'add', 'remove', 'margin'
  const [amount, setAmount] = useState('10000');
  const [gstRate, setGstRate] = useState('18');
  const [copiedKey, setCopiedKey] = useState(null);

  // Margin Calculator states
  const [costPrice, setCostPrice] = useState('5000');
  const [marginPercent, setMarginPercent] = useState('25');

  const [interState, setInterState] = useState(false);
  const toast = useToast();

  const copyToClipboard = async (text, key) => {
    try {
      if (!navigator.clipboard) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      toast('Could not copy — your browser blocked clipboard access. Select the amount and copy it manually.', 'error');
    }
  };

  const amt = parseAmount(amount);
  const rateNum = parseAmount(gstRate);
  const rate = Number.isFinite(rateNum) ? rateNum : 0;
  const inputError =
    String(amount).trim() !== '' && (!Number.isFinite(amt) || amt < 0) ? 'Enter an amount of ₹0 or more.'
      : String(gstRate).trim() !== '' && (!Number.isFinite(rateNum) || rateNum < 0 || rateNum > 100) ? 'GST rate must be between 0 and 100%.'
      : '';
  const safeAmt = !inputError && Number.isFinite(amt) ? amt : 0;

  // All money in integer paise (see utils/gstMath.js)
  const fwd = addGst(safeAmt, rate, interState);
  const rev = removeGst(safeAmt, rate, interState);
  const f = formatPaise;

  // Margin calculations
  const cp = parseAmount(costPrice);
  const mp = parseAmount(marginPercent);
  const cpOk = Number.isFinite(cp) && cp >= 0;
  const mpOk = Number.isFinite(mp) && mp >= 0;
  const marginValid = cpOk && mpOk && mp < 100;
  const marginError = !cpOk ? 'Enter a cost price of ₹0 or more.'
    : !mpOk ? 'Enter a percentage of 0 or more.'
    : mp >= 100 ? 'A gross margin must be below 100% (at 100% the selling price would be infinite). The markup option below still works.'
    : '';
  const cpPaise = cpOk ? roundHalfUp(cp * 100) : 0;
  // Margin is a share of the selling price: SP = CP / (1 − m); markup is added on cost: SP = CP × (1 + m)
  const sellingPriceMargin = marginValid ? roundHalfUp(cpPaise / (1 - mp / 100)) : 0;
  const marginProfit = sellingPriceMargin - cpPaise;
  const sellingPriceMarkup = cpOk && mpOk ? roundHalfUp(cpPaise * (1 + mp / 100)) : 0;
  const markupProfit = sellingPriceMarkup - cpPaise;
  const halfRate = (rate / 2).toLocaleString('en-IN', { maximumFractionDigits: 3 });

  return (
    <div className="tool-page" style={{ padding: '24px', maxWidth: '1100px', margin: '0 auto', width: '100%' }}>
      <div style={{ marginBottom: '24px' }}>
        <h2 style={{ fontSize: '24px', fontWeight: '800', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span>🧮</span> Indian GST & Business Profit Margin Calculator
        </h2>
        <p style={{ color: 'var(--text-muted)', fontSize: '14px', marginTop: '4px' }}>
          Instant Forward & Reverse GST Tax Breakdown with CGST/SGST Split and Commercial Profit Margins
        </p>
      </div>

      {/* Mode Switch Tabs */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginBottom: '24px' }}>
        <button
          className={`btn ${calcType === 'add' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setCalcType('add')}
        >
          ➕ Add GST (Exclusive to Inclusive)
        </button>
        <button
          className={`btn ${calcType === 'remove' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setCalcType('remove')}
        >
          ➖ Extract / Remove GST (From MRP)
        </button>
        <button
          className={`btn ${calcType === 'margin' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setCalcType('margin')}
        >
          📈 Profit Margin & Markup
        </button>
      </div>

      {/* Main Calculator Body */}
      {calcType !== 'margin' ? (
        <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '24px' }}>
          {/* Inputs Card */}
          <div className="card" style={{ padding: '24px' }}>
            <h3 style={{ fontSize: '16px', fontWeight: '700', marginBottom: '16px', color: 'var(--text-main)' }}>
              {calcType === 'add' ? '1. Enter Base / Net Amount' : '1. Enter Total MRP / Gross Amount'}
            </h3>

            <div className="form-group" style={{ marginBottom: '20px' }}>
              <label className="form-label" htmlFor="gstcalcula-f1">
                {calcType === 'add' ? 'Initial Net Amount (₹)' : 'Total Gross Amount including GST (₹)'}
              </label>
              <div className="input-with-icon">
                <span className="input-icon">₹</span>
                <input id="gstcalcula-f1"
                  type="number"
                  className="form-input"
                  style={{ fontSize: '18px', fontWeight: '700', paddingLeft: '32px' }}
                  min="0"
                  step="0.01"
                  aria-label="Amount in rupees"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: '20px' }}>
              <label className="form-label" htmlFor="gst-custom-rate">Select Standard GST Slab Rate (%)</label>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
                {GST_SLABS.map((slab) => (
                  <button
                    key={slab}
                    type="button"
                    className={`btn ${rate === slab ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ flex: '1', minWidth: '60px', padding: '8px 12px' }}
                    onClick={() => setGstRate(String(slab))}
                  >
                    {slab}%
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <label htmlFor="gst-custom-rate" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Or Custom Rate:</label>
                <input
                  id="gst-custom-rate"
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  className="form-input"
                  style={{ width: '80px' }}
                  value={gstRate}
                  onChange={(e) => setGstRate(e.target.value)}
                />
                <span>%</span>
              </div>
              <p className="form-card-note">
                Slabs after the Sep-2025 GST rate change. Legacy rates ({GST_LEGACY_RATES.join('% / ')}%) and special rates can be typed as a custom rate.
              </p>
              <label className="checkbox-row">
                <input type="checkbox" checked={interState} onChange={(e) => setInterState(e.target.checked)} />
                <span>Inter-state supply (IGST instead of CGST + SGST)</span>
              </label>
              {inputError && <p className="field-error" role="alert">{inputError}</p>}
            </div>
          </div>

          {/* Results Summary Card */}
          <div className="card" style={{ padding: '24px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', border: '1px solid var(--primary-glow)' }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <h3 style={{ fontSize: '16px', fontWeight: '700', color: 'var(--primary)' }}>Detailed Tax Breakdown</h3>
                <span className="badge badge-active">{rate}% GST</span>
              </div>

              {calcType === 'add' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid var(--border-glass)' }}>
                    <span style={{ color: 'var(--text-muted)' }}>Net Base Amount:</span>
                    <strong style={{ fontSize: '16px' }}>₹ {f(fwd.base)}</strong>
                  </div>
                  <TaxSplitRows t={fwd} interState={interState} rate={rate} halfRate={halfRate} f={f} prefix="" />
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border-glass)' }}>
                    <span style={{ color: 'var(--text-muted)' }}>Total GST Tax Amount:</span>
                    <strong style={{ color: 'var(--c-warning)' }}>₹ {f(fwd.tax)}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '14px 0', borderTop: '2px solid var(--primary)', marginTop: '8px', fontSize: '18px' }}>
                    <span style={{ fontWeight: '800' }}>Gross Amount (Payable):</span>
                    <strong style={{ color: 'var(--c-success)', fontFamily: "'JetBrains Mono', monospace" }}>
                      ₹ {f(fwd.gross)}
                    </strong>
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid var(--border-glass)' }}>
                    <span style={{ color: 'var(--text-muted)' }}>Gross Amount (MRP):</span>
                    <strong style={{ fontSize: '16px' }}>₹ {f(rev.gross)}</strong>
                  </div>
                  <TaxSplitRows t={rev} interState={interState} rate={rate} halfRate={halfRate} f={f} prefix="Extracted " />
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border-glass)' }}>
                    <span style={{ color: 'var(--text-muted)' }}>Total Embedded Tax:</span>
                    <strong style={{ color: 'var(--c-warning)' }}>₹ {f(rev.tax)}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '14px 0', borderTop: '2px solid var(--primary)', marginTop: '8px', fontSize: '18px' }}>
                    <span style={{ fontWeight: '800' }}>Actual Net Base Price:</span>
                    <strong style={{ color: 'var(--c-success)', fontFamily: "'JetBrains Mono', monospace" }}>
                      ₹ {f(rev.base)}
                    </strong>
                  </div>
                </div>
              )}
            </div>

            <button
              className="btn btn-secondary"
              style={{ width: '100%', marginTop: '20px' }}
              onClick={() => {
                const total = ((calcType === 'add' ? fwd.gross : rev.base) / 100).toFixed(2);
                copyToClipboard(total, 'result');
              }}
            >
              {copiedKey === 'result' ? '✅ Copied to Clipboard!' : '📋 Copy Final Amount'}
            </button>
          </div>
        </div>
      ) : (
        /* Margin & Markup Calculator */
        <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '24px' }}>
          <div className="card" style={{ padding: '24px' }}>
            <h3 style={{ fontSize: '16px', fontWeight: '700', marginBottom: '16px', color: 'var(--text-main)' }}>
              1. Cost Price & Target Margin %
            </h3>

            <div className="form-group" style={{ marginBottom: '20px' }}>
              <label className="form-label" htmlFor="gstcalcula-f2">Cost Price / Purchase Price (CP)</label>
              <div className="input-with-icon">
                <span className="input-icon">₹</span>
                <input id="gstcalcula-f2"
                  type="number"
                  className="form-input"
                  style={{ fontSize: '18px', fontWeight: '700', paddingLeft: '32px' }}
                  min="0"
                  step="0.01"
                  aria-label="Cost price in rupees"
                  value={costPrice}
                  onChange={(e) => setCostPrice(e.target.value)}
                />
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: '20px' }}>
              <label className="form-label" htmlFor="gstcalcula-f3">Target Margin / Markup (%)</label>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
                {[10, 15, 20, 25, 30, 40, 50].map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`btn ${mp === m ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ flex: '1', minWidth: '55px', padding: '6px 10px' }}
                    onClick={() => setMarginPercent(String(m))}
                  >
                    {m}%
                  </button>
                ))}
              </div>
              <input id="gstcalcula-f3"
                type="number"
                min="0"
                step="0.01"
                aria-label="Margin or markup percent"
                className="form-input"
                value={marginPercent}
                onChange={(e) => setMarginPercent(e.target.value)}
              />
              {marginError && <p className="field-error" role="alert">{marginError}</p>}
            </div>
          </div>

          <div className="card" style={{ padding: '24px', border: '1px solid var(--primary-glow)' }}>
            <h3 style={{ fontSize: '16px', fontWeight: '700', color: 'var(--primary)', marginBottom: '16px' }}>
              Pricing Comparison
            </h3>

            <div style={{ background: 'rgba(59, 130, 246, 0.08)', border: '1px solid rgba(59, 130, 246, 0.25)', borderRadius: '8px', padding: '16px', marginBottom: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: '700', color: 'var(--c-info)' }}>Option A: Gross Margin ({mp}%)</span>
                <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>% of Selling Price</span>
              </div>
              <div style={{ fontSize: '22px', fontWeight: '800', color: 'var(--c-success)', margin: '6px 0', fontFamily: "'JetBrains Mono', monospace" }}>
                {marginValid ? `₹ ${f(sellingPriceMargin)}` : '—'}
              </div>
              <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                {marginValid ? `Profit: ₹ ${f(marginProfit)} | Revenue Share: ${mp}%` : 'Not possible at this percentage'}
              </p>
            </div>

            <div style={{ background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.25)', borderRadius: '8px', padding: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: '700', color: 'var(--c-success)' }}>Option B: Cost Markup ({mp}%)</span>
                <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>% on Cost Price</span>
              </div>
              <div style={{ fontSize: '22px', fontWeight: '800', color: 'var(--c-success)', margin: '6px 0', fontFamily: "'JetBrains Mono', monospace" }}>
                ₹ {f(sellingPriceMarkup)}
              </div>
              <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                Profit: ₹ {f(markupProfit)} | Added to Cost: {mpOk ? mp : 0}%
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function TaxSplitRows({ t, interState, rate, halfRate, f, prefix }) {
  const row = { display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border-glass)' };
  if (interState) {
    return (
      <div style={row}>
        <span style={{ color: 'var(--text-muted)' }}>{prefix}IGST ({rate}%):</span>
        <span style={{ color: 'var(--c-info)' }}>₹ {f(t.igst)}</span>
      </div>
    );
  }
  return (
    <>
      <div style={row}>
        <span style={{ color: 'var(--text-muted)' }}>{prefix}CGST ({halfRate}%):</span>
        <span style={{ color: 'var(--c-info)' }}>₹ {f(t.cgst)}</span>
      </div>
      <div style={row}>
        <span style={{ color: 'var(--text-muted)' }}>{prefix}SGST / UTGST ({halfRate}%):</span>
        <span style={{ color: 'var(--c-info)' }}>₹ {f(t.sgst)}</span>
      </div>
    </>
  );
}
