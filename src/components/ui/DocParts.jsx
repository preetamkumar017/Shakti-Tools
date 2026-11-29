import React, { useEffect, useRef } from 'react';
import { useConfirm, useToast } from './FeedbackProvider';
import { printA4, PRINT_DOC_EVENT } from '../../utils/print';
import { GST_LEGACY_RATES, GST_SLABS, GST_SPECIAL_RATES } from '../../utils/gstMath';
import { validateGstin } from '../../utils/gstStates';

/**
 * Header buttons shared by the A4 document tools.
 * - Clear: empties every field (and so removes the personal details saved in this browser)
 * - Sample: loads the demo document
 * - Print: shows `getPrintWarnings()` (if any) for confirmation, then prints on A4
 */
export function DocActions({ docName, setData, makeSample, makeBlank, getPrintWarnings }) {
  const confirm = useConfirm();
  const toast = useToast();

  const onClear = async () => {
    const ok = await confirm({
      title: `Clear this ${docName}?`,
      message: `All fields are emptied and the ${docName} details saved in this browser are deleted.`,
      confirmLabel: 'Clear all fields',
      danger: true
    });
    if (ok) {
      setData(makeBlank());
      toast(`${docName[0].toUpperCase()}${docName.slice(1)} cleared.`, 'info');
    }
  };

  const onSample = async () => {
    const ok = await confirm({
      title: 'Load sample data?',
      message: 'Your current details are replaced with demo data.',
      confirmLabel: 'Load sample'
    });
    if (ok) setData(makeSample());
  };

  const onPrint = async () => {
    const warnings = getPrintWarnings ? getPrintWarnings() : [];
    if (warnings.length) {
      const go = await confirm({
        title: 'Check before printing',
        message: [...warnings, 'Print anyway?'],
        confirmLabel: 'Print anyway'
      });
      if (!go) return;
    }
    printA4();
  };

  // The top bar's Print button goes through the same checks.
  const onPrintRef = useRef(onPrint);
  onPrintRef.current = onPrint;
  useEffect(() => {
    const handler = () => onPrintRef.current();
    window.addEventListener(PRINT_DOC_EVENT, handler);
    return () => window.removeEventListener(PRINT_DOC_EVENT, handler);
  }, []);

  return (
    <div className="doc-actions">
      <button type="button" className="btn btn-secondary btn-sm" onClick={onClear} title="Empty all fields and delete saved details">
        🧹 Clear
      </button>
      <button type="button" className="btn btn-secondary btn-sm" onClick={onSample} title="Load demo data">
        📄 Sample
      </button>
    </div>
  );
}

export function StorageNote() {
  return (
    <p className="storage-note">
      🔒 Saved automatically in this browser only — nothing is uploaded. It is not encrypted, so use <strong>Clear</strong> on shared computers.
    </p>
  );
}

/** Visible on screen and in print while demo details are still in the document. */
export function SampleWatermark({ show }) {
  if (!show) return null;
  return (
    <div className="sample-watermark" aria-hidden="true">
      SAMPLE
    </div>
  );
}

export function SampleBanner({ show, what = 'company and bank details' }) {
  if (!show) return null;
  return (
    <div className="sample-banner" role="note">
      ⚠️ This is <strong>sample data</strong>. Replace the {what} with your own (or press <strong>Clear</strong>) — the
      printout is marked “SAMPLE” until you do.
    </div>
  );
}

const fmtRate = (r) => `${r}%`;

/** GST rate dropdown: current slabs, special rates, legacy rates, plus any other saved value. */
export function GstRateSelect({ value, onChange, ...rest }) {
  const v = String(value ?? '');
  const known = [...GST_SLABS, ...GST_SPECIAL_RATES, ...GST_LEGACY_RATES].map(String);
  return (
    <select className="form-input" value={v} onChange={(e) => onChange(e.target.value)} {...rest}>
      <optgroup label="GST slabs">
        {GST_SLABS.map((r) => <option key={r} value={String(r)}>{fmtRate(r)}</option>)}
      </optgroup>
      <optgroup label="Special rates">
        {GST_SPECIAL_RATES.map((r) => <option key={r} value={String(r)}>{fmtRate(r)}</option>)}
      </optgroup>
      <optgroup label="Legacy (before 22-Sep-2025)">
        {GST_LEGACY_RATES.map((r) => <option key={r} value={String(r)}>{fmtRate(r)} (legacy)</option>)}
      </optgroup>
      {v !== '' && !known.includes(v) && <option value={v}>{v}% (custom)</option>}
    </select>
  );
}

/** Small inline hint under a GSTIN input (nothing when empty or valid). */
export function GstinHint({ value, optional }) {
  const res = validateGstin(value);
  if (res.empty) return optional ? null : <p className="field-hint-warn">GSTIN is empty.</p>;
  if (res.valid) return <p className="field-hint-ok">✓ Valid GSTIN</p>;
  return <p className="field-hint-warn">{res.message}</p>;
}

/**
 * One line item in the Invoice / Quotation / Challan editors:
 * description on the first line, small labelled fields below.
 * fields: [{ key, label, type: 'text' | 'number' | 'gst', min?, step?, placeholder? }]
 */
export function ItemRow({ index, item, fields, onChange, onRemove, canRemove }) {
  const n = index + 1;
  return (
    <div className="item-row">
      <div className="item-row-head">
        <span className="item-no" aria-hidden="true">{n}</span>
        <input
          type="text"
          className="form-input item-desc"
          placeholder="Item / service description"
          aria-label={`Item ${n} description`}
          value={item.desc}
          onChange={(e) => onChange('desc', e.target.value)}
        />
        <button
          type="button"
          className="item-remove"
          onClick={onRemove}
          disabled={!canRemove}
          title={canRemove ? 'Remove item' : 'At least one item is needed'}
          aria-label={`Remove item ${n}`}
        >
          🗑️
        </button>
      </div>
      <div className="item-fields">
        {fields.map((f) => (
          <label key={f.key} className={`item-field item-field-${f.key}`}>
            <span>{f.label}</span>
            {f.type === 'gst' ? (
              <GstRateSelect value={item[f.key]} onChange={(v) => onChange(f.key, v)} aria-label={`Item ${n} GST rate`} />
            ) : (
              <input
                className="form-input"
                type={f.type}
                min={f.min}
                step={f.step}
                inputMode={f.type === 'number' ? 'decimal' : undefined}
                placeholder={f.placeholder}
                value={item[f.key]}
                onChange={(e) => onChange(f.key, e.target.value)}
              />
            )}
          </label>
        ))}
      </div>
    </div>
  );
}
