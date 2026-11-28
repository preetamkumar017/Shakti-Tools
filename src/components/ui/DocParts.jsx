import React from 'react';
import { useConfirm, useToast } from './FeedbackProvider';
import { printA4 } from '../../utils/print';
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

  return (
    <div className="doc-actions">
      <button type="button" className="btn btn-secondary btn-sm" onClick={onClear} title="Empty all fields and delete saved details">
        🧹 Clear
      </button>
      <button type="button" className="btn btn-secondary btn-sm" onClick={onSample} title="Load demo data">
        📄 Sample
      </button>
      <button type="button" className="btn btn-primary btn-sm" onClick={onPrint}>
        🖨️ Print / Save PDF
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
