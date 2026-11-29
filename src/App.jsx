import React, { useState, useEffect, useRef, useCallback, lazy, Suspense } from 'react';
import Sidebar from './components/Sidebar';
import TopNavbar from './components/TopNavbar';
import ChequeForm from './components/ChequeForm';
import ChequeCanvas from './components/ChequeCanvas';
import CoordinateInspector from './components/CoordinateInspector';
import ChequeHistory from './components/ChequeHistory';
import CalibrationModal from './components/CalibrationModal';
import DashboardView from './components/DashboardView';
import { useConfirm, useToast } from './components/ui/FeedbackProvider';

// Each tool is loaded on demand so the first visit downloads only the shell + dashboard.
const InvoiceTool = lazy(() => import('./components/InvoiceTool'));
const ReceiptTool = lazy(() => import('./components/ReceiptTool'));
const SalarySlipTool = lazy(() => import('./components/SalarySlipTool'));
const QuotationTool = lazy(() => import('./components/QuotationTool'));
const ChallanTool = lazy(() => import('./components/ChallanTool'));
const GstCalculatorTool = lazy(() => import('./components/GstCalculatorTool'));
const WordsConverterTool = lazy(() => import('./components/WordsConverterTool'));
const BankStatementTool = lazy(() => import('./components/BankStatementTool'));
const PrivacyPage = lazy(() => import('./components/LegalPages').then((m) => ({ default: m.PrivacyPage })));
const TermsPage = lazy(() => import('./components/LegalPages').then((m) => ({ default: m.TermsPage })));
const AboutPage = lazy(() => import('./components/LegalPages').then((m) => ({ default: m.AboutPage })));
const NotFoundPage = lazy(() => import('./components/LegalPages').then((m) => ({ default: m.NotFoundPage })));
import ToolInfo from './components/ToolInfo';

import { numberToIndianWords, splitChequeWords, formatIndianCurrency } from './utils/wordsConverter';
import { getSavedPresets, savePreset, resetPresetToDefault } from './utils/presets';
import { getChequeHistory, saveChequeToHistory, deleteChequeRecord, clearChequeHistory, exportHistoryToCSV } from './utils/storage';
import { getString, setString } from './utils/safeStorage';
import { todayLocalISO } from './utils/dates';
import { validateCheque } from './utils/chequeValidation';
import { printWithPageStyle } from './utils/print';
import { currentRoute, idFromPath, navigate } from './utils/router';
import { applyPageMeta } from './seo/applyPageMeta';

function cloneCoords(bank) {
  const c = JSON.parse(JSON.stringify(bank.coordinates));
  if (c?.date && (c.date.yearGap === undefined || c.date.yearGap > 4.5)) c.date.yearGap = 3.0;
  return c;
}

/** Millimetre positions of every cheque element for print. */
function chequePositionsCss(c, gx, gy) {
  return `
        #chq-date-container {
          position: absolute !important;
          left: ${c.date.x + gx}mm !important;
          top: ${c.date.y + gy}mm !important;
          display: flex !important;
          align-items: center !important;
        }
        #chq-digit-0, #chq-digit-1, #chq-digit-2, #chq-digit-3, #chq-digit-4, #chq-digit-5, #chq-digit-6, #chq-digit-7 {
          width: ${c.date.boxWidth}mm !important;
          height: ${c.date.boxHeight}mm !important;
          text-align: center !important;
          font-family: 'JetBrains Mono', 'Courier New', monospace !important;
          font-size: ${c.date.fontSize}pt !important;
          font-weight: 800 !important;
          color: #000000 !important;
        }
        #chq-digit-0, #chq-digit-2, #chq-digit-4, #chq-digit-5, #chq-digit-6 {
          margin-right: ${c.date.boxGap}mm !important;
        }
        #chq-digit-1 {
          margin-right: ${c.date.groupGap || 2.5}mm !important;
        }
        #chq-digit-3 {
          margin-right: ${(c.date.yearGap !== undefined && c.date.yearGap <= 4.5) ? c.date.yearGap : 3.0}mm !important;
        }
        #chq-payee { left: ${c.payee.x + gx}mm !important; top: ${c.payee.y + gy}mm !important; font-size: ${c.payee.fontSize || 13}pt !important; }
        #chq-words-1 { left: ${c.wordsLine1.x + gx}mm !important; top: ${c.wordsLine1.y + gy}mm !important; font-size: ${c.wordsLine1.fontSize || 12}pt !important; }
        #chq-words-2 { left: ${c.wordsLine2.x + gx}mm !important; top: ${c.wordsLine2.y + gy}mm !important; font-size: ${c.wordsLine2.fontSize || 12}pt !important; }
        #chq-amount { left: ${c.amountNum.x + gx}mm !important; top: ${c.amountNum.y + gy}mm !important; font-size: ${c.amountNum.fontSize || 15}pt !important; }
        #chq-crossing { left: ${c.crossing.x + gx}mm !important; top: ${c.crossing.y + gy}mm !important; }
        #chq-bearer { left: ${c.bearerStrike.x + gx}mm !important; top: ${c.bearerStrike.y + gy}mm !important; width: ${c.bearerStrike.width || 14}mm !important; }
        #chq-signatory { left: ${c.signatory.x + gx}mm !important; top: ${c.signatory.y + gy}mm !important; font-size: ${c.signatory.fontSize || 11}pt !important; }`;
}

export default function App() {
  const showToast = useToast();
  const askConfirm = useConfirm();

  const [activeTool, setActiveTool] = useState(() => currentRoute());
  const [banks, setBanks] = useState(() => getSavedPresets());
  const [activeBankId, setActiveBankId] = useState('sbi');
  const [coordinates, setCoordinates] = useState(() => cloneCoords(getSavedPresets().sbi));

  const [selectedElementKey, setSelectedElementKey] = useState('payee');

  const [formData, setFormData] = useState(() => ({
    chequeNo: '000124',
    date: todayLocalISO(),
    payee: 'M/S HINDUSTAN SUPPLIERS',
    amount: '125450',
    acPayee: true,
    strikeBearer: true,
    notNegotiable: false,
    signatoryText: 'For SHAKTI TOOLS ENTERPRISE',
    wordsStyle: 'suffix'
  }));

  const [globalOffsetX, setGlobalOffsetX] = useState(0);
  const [globalOffsetY, setGlobalOffsetY] = useState(0);
  const [isCalibrationOpen, setIsCalibrationOpen] = useState(false);

  const [theme, setTheme] = useState(() => (getString('shakti_tools_theme', 'dark') === 'light' ? 'light' : 'dark'));
  const [historyRecords, setHistoryRecords] = useState(() => getChequeHistory());
  const printingRef = useRef(false);
  const [menuOpen, setMenuOpen] = useState(false);

  // Sync theme to root html element
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    setString('shakti_tools_theme', theme);
  }, [theme]);

  // ---------- routing (/tool-id) ----------
  useEffect(() => {
    const onPop = () => setActiveTool(idFromPath(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const selectTool = useCallback((toolId) => {
    navigate(toolId);
    setActiveTool(toolId);
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    applyPageMeta(activeTool);
  }, [activeTool]);

  // Switch Bank Preset
  const handleSelectBank = (bankId) => {
    setActiveBankId(bankId);
    const bankData = banks[bankId] || banks['custom'];
    setCoordinates(cloneCoords(bankData));
    showToast(`Switched to ${bankData.name}`);
  };

  // Reset Coordinates
  const handleResetCoords = () => {
    const def = resetPresetToDefault(activeBankId);
    if (def) {
      setCoordinates(cloneCoords(def));
      setBanks(getSavedPresets());
      showToast(`Reset ${activeBankId.toUpperCase()} coordinates to defaults`);
    }
  };

  // Save current coordinates to active preset
  const handleSavePreset = () => {
    const currentBank = { ...banks[activeBankId], coordinates };
    const ok = savePreset(activeBankId, currentBank);
    setBanks(getSavedPresets());
    if (ok) showToast(`Saved layout settings for ${currentBank.name}!`);
    else showToast('Could not save — browser storage is full or blocked.', 'error');
  };

  // Update a single coordinate via drag
  const handleUpdateCoordinate = (key, newX, newY) => {
    setCoordinates((prev) => ({
      ...prev,
      [key]: {
        ...prev[key],
        x: newX,
        y: newY
      }
    }));
  };

  // Nudge coordinate
  const handleNudge = (key, deltaX, deltaY) => {
    setCoordinates((prev) => {
      const current = prev[key];
      if (!current) return prev;
      const x = Math.max(0, Math.min(203, parseFloat((current.x + deltaX).toFixed(1))));
      const y = Math.max(0, Math.min(89, parseFloat((current.y + deltaY).toFixed(1))));
      return {
        ...prev,
        [key]: {
          ...current,
          x,
          y
        }
      };
    });
  };

  // Update a specific nested property in coordinate (e.g. date.boxWidth, date.boxGap)
  const handleUpdateCoordField = (key, field, value) => {
    setCoordinates((prev) => ({
      ...prev,
      [key]: {
        ...prev[key],
        [field]: value
      }
    }));
  };

  // Form field change
  const handleFormChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  // Derived values for words and format
  const chequeCheck = validateCheque(formData);
  const amountOk = !chequeCheck.errors.amount;
  const rawWords = amountOk ? numberToIndianWords(formData.amount, { style: formData.wordsStyle }) : '';
  const wordsSplit = splitChequeWords(rawWords, 48);
  const formattedAmount = amountOk ? formatIndianCurrency(formData.amount) : '';

  // Print Cheque Handler
  const handlePrintCheque = async () => {
    if (printingRef.current) return; // a print is already in progress (double click)
    const check = validateCheque(formData);
    if (!check.ok) {
      await askConfirm({
        title: 'Fix these before printing',
        message: Object.values(check.errors),
        confirmLabel: 'OK',
        hideCancel: true
      });
      return;
    }
    if (check.warnings.length) {
      const go = await askConfirm({
        title: 'Check before printing',
        message: [...check.warnings, 'Print this cheque anyway?'],
        confirmLabel: 'Print anyway'
      });
      if (!go) return;
    }
    if (printingRef.current) return;
    printingRef.current = true;
    // Re-enable once the print dialog has had time to open (and close, in browsers where print() blocks).
    setTimeout(() => { printingRef.current = false; }, 1500);

    // Save to register
    const newRecords = saveChequeToHistory({
      date: formData.date,
      chequeNo: formData.chequeNo.trim(),
      bankName: banks[activeBankId]?.name || 'Standard CTS-2010',
      payee: formData.payee.trim(),
      amount: formData.amount,
      amountWords: rawWords,
      acPayee: formData.acPayee
    });
    setHistoryRecords(newRecords);

    const currentBank = banks[activeBankId] || { chequeWidth: 203, chequeHeight: 89 };
    showToast('Cheque details logged. Opening Print dialog...');
    printWithPageStyle(
      `@media print {
        @page { size: ${currentBank.chequeWidth}mm ${currentBank.chequeHeight}mm; margin: 0; }
        ${chequePositionsCss(coordinates, globalOffsetX, globalOffsetY)}
      }`,
      { delay: 300 }
    );
  };

  // Print Calibration Test Sheet (same positions as the real cheque, on plain A4)
  const handlePrintTestSheet = () => {
    setIsCalibrationOpen(false);
    showToast('Printing Test Calibration Sheet on plain A4...');
    printWithPageStyle(
      `@media print {
        @page { size: A4; margin: 15mm; }
        .cheque-leaf {
          border: 2px dashed #000000 !important;
          background: #ffffff !important;
        }
        .grid-overlay {
          display: block !important;
          opacity: 0.8 !important;
        }
        ${chequePositionsCss(coordinates, globalOffsetX, globalOffsetY)}
      }`,
      { delay: 400 }
    );
  };

  // History Actions
  const handleReloadHistory = (record) => {
    setFormData((prev) => ({
      ...prev,
      chequeNo: record.chequeNo,
      date: record.date,
      payee: record.payee,
      amount: String(record.amount),
      acPayee: record.acPayee,
      strikeBearer: true,
      notNegotiable: false
    }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showToast(`Loaded Cheque #${record.chequeNo} into editor!`);
  };

  const handleDeleteHistory = (id) => {
    const updated = deleteChequeRecord(id);
    setHistoryRecords(updated);
    showToast('Record deleted.', 'info');
  };

  const handleClearHistory = async () => {
    const ok = await askConfirm({
      title: 'Clear cheque register?',
      message: 'All cheque register records in this browser will be deleted. Export CSV first if you need them.',
      confirmLabel: 'Delete all records',
      danger: true
    });
    if (ok) {
      clearChequeHistory();
      setHistoryRecords([]);
      showToast('Cheque register cleared.', 'info');
    }
  };

  const handleExportCsv = () => {
    const success = exportHistoryToCSV();
    if (success) {
      showToast('Exported Cheque Register to CSV!');
    } else {
      showToast('No records to export.', 'info');
    }
  };

  return (
    <>
      {/* Atmosphere Orbs */}
      <div className="bg-ambient-glow print-hide" aria-hidden="true">
        <div className="glow-orb-1" />
        <div className="glow-orb-2" />
      </div>

      <div className="app-container">
        {/* Sidebar */}
        {menuOpen && <div className="sidebar-backdrop print-hide" onClick={() => setMenuOpen(false)} aria-hidden="true" />}
        <Sidebar
          open={menuOpen}
          onClose={() => setMenuOpen(false)}
          activeTool={activeTool}
          onSelectTool={selectTool}
          onScrollToHistory={() => {
            document.getElementById('section-history')?.scrollIntoView({ behavior: 'smooth' });
          }}
          onOpenCalibration={() => setIsCalibrationOpen(true)}
        />

        {/* Main Content Area */}
        <main className="main-content" id="main-content">
          <TopNavbar
            activeTool={activeTool}
            banks={banks}
            activeBankId={activeBankId}
            onSelectBank={handleSelectBank}
            onOpenCalibration={() => setIsCalibrationOpen(true)}
            onResetCoords={handleResetCoords}
            onPrintCheque={handlePrintCheque}
            theme={theme}
            onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            onOpenMenu={() => setMenuOpen(true)}
          />

          {/* Conditional Tool Views */}
          {activeTool === 'cheque' && (
            <>
              {/* Workspace Studio */}
              <div className="workspace-layout">
                {/* Left Column: Form */}
                <ChequeForm
                  formData={formData}
                  onChange={handleFormChange}
                  activeBankName={banks[activeBankId]?.name || 'Standard'}
                  wordsPreview={rawWords}
                  errors={chequeCheck.errors}
                  warnings={chequeCheck.warnings}
                />

                {/* Right Column: Canvas Studio */}
                <div>
                  <ChequeCanvas
                    activeBank={banks[activeBankId]}
                    coordinates={coordinates}
                    formData={formData}
                    wordsSplit={wordsSplit}
                    formattedAmount={formattedAmount}
                    selectedElementKey={selectedElementKey}
                    onSelectElement={setSelectedElementKey}
                    onUpdateCoordinate={handleUpdateCoordinate}
                    globalOffsetX={globalOffsetX}
                    globalOffsetY={globalOffsetY}
                  />

                  <CoordinateInspector
                    activeBank={banks[activeBankId]}
                    selectedKey={selectedElementKey}
                    coordinates={coordinates}
                    onNudge={handleNudge}
                    onUpdateCoordField={handleUpdateCoordField}
                    onSavePreset={handleSavePreset}
                  />
                </div>
              </div>

              {/* Cheque Register / History */}
              <ChequeHistory
                records={historyRecords}
                onReload={handleReloadHistory}
                onDelete={handleDeleteHistory}
                onClear={handleClearHistory}
                onExportCsv={handleExportCsv}
              />
            </>
          )}

          {activeTool === 'dashboard' && (
            <DashboardView
              onSelectTool={selectTool}
              chequeHistoryCount={historyRecords.length}
              banksCount={Object.keys(banks).length}
            />
          )}

          <Suspense fallback={<div className="bs-empty" role="status">Loading…</div>}>
            {activeTool === 'invoice' && <InvoiceTool />}
            {activeTool === 'receipt' && <ReceiptTool />}
            {activeTool === 'salary' && <SalarySlipTool />}
            {activeTool === 'quotation' && <QuotationTool />}
            {activeTool === 'challan' && <ChallanTool />}
            {activeTool === 'calculator' && <GstCalculatorTool />}
            {activeTool === 'converter' && <WordsConverterTool />}
            {activeTool === 'bank-statement' && <BankStatementTool />}
            {activeTool === 'privacy' && <PrivacyPage onDataCleared={() => { setHistoryRecords([]); setBanks(getSavedPresets()); }} />}
            {activeTool === 'terms' && <TermsPage />}
            {activeTool === 'about' && <AboutPage />}
            {activeTool === 'not-found' && <NotFoundPage onHome={() => selectTool('dashboard')} />}
          </Suspense>

          <ToolInfo pageId={activeTool} />
        </main>
      </div>

      {/* Printer Calibration Modal */}
      <CalibrationModal
        isOpen={isCalibrationOpen}
        onClose={() => setIsCalibrationOpen(false)}
        offsetX={globalOffsetX}
        offsetY={globalOffsetY}
        onChangeOffset={(axis, val) => {
          if (axis === 'x') setGlobalOffsetX(val);
          if (axis === 'y') setGlobalOffsetY(val);
        }}
        onPrintTestSheet={handlePrintTestSheet}
      />
    </>
  );
}
