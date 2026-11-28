import React, { useEffect, useMemo, useState } from 'react';
import { formatDisplayDate, formatINR } from '../../utils/bankStatement/parseUtils.js';
import { TXN_STATUS_LABEL } from '../../utils/bankStatement/constants.js';

const EMPTY_FORM = { transactionDate: '', valueDate: '', narration: '', referenceNumber: '', debit: '', credit: '', balance: '' };
const PAGE_SIZES = [25, 50, 100, 250];

const toForm = (t) => ({
  transactionDate: t.transactionDate || '',
  valueDate: t.valueDate || '',
  narration: t.narration || '',
  referenceNumber: t.referenceNumber || '',
  debit: t.debit ? String(t.debit) : '',
  credit: t.credit ? String(t.credit) : '',
  balance: t.balance === null || t.balance === undefined ? '' : String(t.balance)
});

function EditCells({ form, setForm }) {
  const f = (k, props = {}) => (
    <input className="form-input" value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} {...props} />
  );
  return (
    <>
      <td>{f('transactionDate', { type: 'date', 'aria-label': 'Transaction date' })}</td>
      <td>{f('valueDate', { type: 'date', 'aria-label': 'Value date' })}</td>
      <td>{f('narration', { 'aria-label': 'Narration', style: { minWidth: 200 } })}</td>
      <td>{f('referenceNumber', { 'aria-label': 'Reference' })}</td>
      <td>{f('debit', { inputMode: 'decimal', 'aria-label': 'Debit', placeholder: '0.00' })}</td>
      <td>{f('credit', { inputMode: 'decimal', 'aria-label': 'Credit', placeholder: '0.00' })}</td>
      <td>{f('balance', { inputMode: 'decimal', 'aria-label': 'Balance' })}</td>
    </>
  );
}

export default function TransactionTable({
  transactions,
  validation,
  selected,
  onSelectionChange,
  onUpdate,
  onAdd,
  onDelete,
  onMarkReviewed,
  pageSize,
  onPageSizeChange
}) {
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sort, setSort] = useState({ key: 'index', dir: 1 });
  const [page, setPage] = useState(1);
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState(EMPTY_FORM);
  const [adding, setAdding] = useState(false);
  const [addForm, setAddForm] = useState(EMPTY_FORM);
  const [expanded, setExpanded] = useState(() => new Set());

  const indexed = useMemo(() => transactions.map((t, i) => ({ t, index: i + 1, v: validation.byId[t.id] })), [transactions, validation]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = indexed.filter(({ t, v }) => {
      if (typeFilter !== 'all' && t.transactionType !== typeFilter) return false;
      if (statusFilter === 'duplicate' ? !v?.isDuplicate : statusFilter !== 'all' && v?.status !== statusFilter) return false;
      if (dateFrom && (!t.transactionDate || t.transactionDate < dateFrom)) return false;
      if (dateTo && (!t.transactionDate || t.transactionDate > dateTo)) return false;
      if (q) {
        const hay = `${t.narration} ${t.referenceNumber} ${t.debit ?? ''} ${t.credit ?? ''} ${t.balance ?? ''} ${formatDisplayDate(t.transactionDate)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    const { key, dir } = sort;
    if (key !== 'index') {
      const val = ({ t }) => {
        if (key === 'date') return t.transactionDate || '';
        if (key === 'debit') return t.debit ?? -1;
        if (key === 'credit') return t.credit ?? -1;
        if (key === 'balance') return t.balance ?? -Infinity;
        return 0;
      };
      list = [...list].sort((a, b) => {
        const x = val(a); const y = val(b);
        return (x < y ? -1 : x > y ? 1 : a.index - b.index) * dir;
      });
    } else if (dir === -1) {
      list = [...list].reverse();
    }
    return list;
  }, [indexed, search, typeFilter, statusFilter, dateFrom, dateTo, sort]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  useEffect(() => { if (page > pageCount) setPage(pageCount); }, [page, pageCount]);
  useEffect(() => { setPage(1); }, [search, typeFilter, statusFilter, dateFrom, dateTo, pageSize]);
  const pageRows = filtered.slice((page - 1) * pageSize, page * pageSize);

  const filteredIds = filtered.map((r) => r.t.id);
  const allFilteredSelected = filteredIds.length > 0 && filteredIds.every((id) => selected.has(id));

  const toggle = (id) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id); else next.add(id);
    onSelectionChange(next);
  };
  const toggleAllFiltered = () => {
    const next = new Set(selected);
    if (allFilteredSelected) filteredIds.forEach((id) => next.delete(id));
    else filteredIds.forEach((id) => next.add(id));
    onSelectionChange(next);
  };
  const toggleExpanded = (id) => {
    const next = new Set(expanded);
    if (next.has(id)) next.delete(id); else next.add(id);
    setExpanded(next);
  };

  const sortBy = (key) => setSort((s) => (s.key === key ? { key, dir: -s.dir } : { key, dir: 1 }));
  const arrow = (key) => (sort.key === key ? (sort.dir === 1 ? ' ▲' : ' ▼') : '');

  const startEdit = (t) => { setEditingId(t.id); setEditForm(toForm(t)); };
  const saveEdit = () => { onUpdate(editingId, editForm); setEditingId(null); };
  const saveAdd = () => { onAdd(addForm); setAddForm(EMPTY_FORM); setAdding(false); };

  const selectedCount = selected.size;

  return (
    <div className="card">
      <div className="card-header" style={{ flexWrap: 'wrap', gap: 10 }}>
        <div className="card-title">📋 4. Transactions ({transactions.length})</div>
        <div className="bs-actions">
          <button className="btn btn-secondary btn-sm" onClick={() => { setAdding(true); setEditingId(null); }}>➕ Add transaction</button>
          <button className="btn btn-secondary btn-sm" onClick={toggleAllFiltered} disabled={!filteredIds.length}>
            {allFilteredSelected ? '☐ Deselect filtered' : `☑ Select all filtered (${filteredIds.length})`}
          </button>
          <button className="btn btn-secondary btn-sm" onClick={() => onSelectionChange(new Set())} disabled={!selectedCount}>Clear selection</button>
          <button className="btn btn-secondary btn-sm" onClick={() => onMarkReviewed([...selected])} disabled={!selectedCount}>✔ Mark selected reviewed</button>
          <button className="btn btn-danger btn-sm" onClick={() => onDelete([...selected])} disabled={!selectedCount}>🗑 Delete selected ({selectedCount})</button>
        </div>
      </div>
      <div className="card-body">
        <div className="bs-toolbar">
          <div className="form-group bs-grow">
            <label className="form-label" htmlFor="bs-search">Search</label>
            <input id="bs-search" className="form-input" placeholder="Narration, reference, amount…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="bs-from">From</label>
            <input id="bs-from" type="date" className="form-input" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="bs-to">To</label>
            <input id="bs-to" type="date" className="form-input" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="bs-type">Type</label>
            <select id="bs-type" className="form-input" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
              <option value="all">All</option>
              <option value="debit">Debits</option>
              <option value="credit">Credits</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="bs-status">Status</label>
            <select id="bs-status" className="form-input" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">All</option>
              <option value="failed">Failed Validation</option>
              <option value="review">Needs Review</option>
              <option value="verified">Verified</option>
              <option value="duplicate">Possible duplicates</option>
            </select>
          </div>
          {(search || dateFrom || dateTo || typeFilter !== 'all' || statusFilter !== 'all') && (
            <button className="btn btn-secondary btn-sm" style={{ marginBottom: 2 }} onClick={() => { setSearch(''); setDateFrom(''); setDateTo(''); setTypeFilter('all'); setStatusFilter('all'); }}>Reset filters</button>
          )}
        </div>

        <div className="table-wrapper">
          <table className="custom-table bs-table">
            <thead>
              <tr>
                <th style={{ width: 30 }}>
                  <input type="checkbox" aria-label="Select all filtered" checked={allFilteredSelected} onChange={toggleAllFiltered} />
                </th>
                <th className="sortable" onClick={() => sortBy('index')}>#{arrow('index')}</th>
                <th className="sortable" onClick={() => sortBy('date')}>Txn Date{arrow('date')}</th>
                <th>Value Date</th>
                <th>Narration</th>
                <th>Reference / UTR</th>
                <th className="num sortable" onClick={() => sortBy('debit')}>Debit{arrow('debit')}</th>
                <th className="num sortable" onClick={() => sortBy('credit')}>Credit{arrow('credit')}</th>
                <th className="num sortable" onClick={() => sortBy('balance')}>Balance{arrow('balance')}</th>
                <th>Status</th>
                <th>Edit</th>
              </tr>
            </thead>
            <tbody>
              {adding && (
                <tr>
                  <td />
                  <td>new</td>
                  <EditCells form={addForm} setForm={setAddForm} />
                  <td><span className="bs-pill neutral">Manual</span></td>
                  <td>
                    <div className="bs-actions">
                      <button className="btn btn-primary btn-sm" onClick={saveAdd}>Add</button>
                      <button className="btn btn-secondary btn-sm" onClick={() => { setAdding(false); setAddForm(EMPTY_FORM); }}>Cancel</button>
                    </div>
                  </td>
                </tr>
              )}
              {pageRows.length === 0 && !adding && (
                <tr><td colSpan={11} className="bs-empty">No transactions match the current filters.</td></tr>
              )}
              {pageRows.map(({ t, index, v }) => {
                const status = v?.status || 'review';
                const isEditing = editingId === t.id;
                const errorsCount = v?.issues.filter((i) => i.level === 'error').length || 0;
                const warnCount = v?.issues.filter((i) => i.level === 'warning').length || 0;
                return (
                  <React.Fragment key={t.id}>
                    <tr className={`${selected.has(t.id) ? 'selected' : ''} row-${status}`}>
                      <td><input type="checkbox" aria-label={`Select transaction ${index}`} checked={selected.has(t.id)} onChange={() => toggle(t.id)} /></td>
                      <td style={{ color: 'var(--text-dim)' }}>{index}{t.sourcePage ? <div style={{ fontSize: 10 }}>p{t.sourcePage}</div> : null}</td>
                      {isEditing ? (
                        <EditCells form={editForm} setForm={setEditForm} />
                      ) : (
                        <>
                          <td style={{ whiteSpace: 'nowrap' }}>{formatDisplayDate(t.transactionDate) || <span className="bs-issue-error">missing</span>}</td>
                          <td style={{ whiteSpace: 'nowrap', color: 'var(--text-muted)' }}>{formatDisplayDate(t.valueDate)}</td>
                          <td className="bs-narr">{t.narration || <span style={{ color: 'var(--text-dim)' }}>—</span>}</td>
                          <td className="bs-ref">{t.referenceNumber}</td>
                          <td className="num bs-mono bs-debit">{t.debit ? formatINR(t.debit) : ''}</td>
                          <td className="num bs-mono bs-credit">{t.credit ? formatINR(t.credit) : ''}</td>
                          <td className="num bs-mono">{t.balance === null ? <span className="bs-issue-warning">—</span> : formatINR(t.balance)}</td>
                        </>
                      )}
                      <td>
                        <button className={`bs-pill ${status}`} onClick={() => toggleExpanded(t.id)} title="Show checks for this row">
                          {TXN_STATUS_LABEL[status]}{errorsCount + warnCount ? ` · ${errorsCount + warnCount}` : ''}
                        </button>
                        {v?.isDuplicate && <div><span className="bs-pill review" style={{ marginTop: 4 }}>Duplicate?</span></div>}
                      </td>
                      <td>
                        {isEditing ? (
                          <div className="bs-actions">
                            <button className="btn btn-primary btn-sm" onClick={saveEdit}>Save</button>
                            <button className="btn btn-secondary btn-sm" onClick={() => setEditingId(null)}>Cancel</button>
                          </div>
                        ) : (
                          <button className="btn btn-secondary btn-sm" onClick={() => startEdit(t)} aria-label={`Edit transaction ${index}`}>✏️</button>
                        )}
                      </td>
                    </tr>
                    {expanded.has(t.id) && (
                      <tr>
                        <td />
                        <td colSpan={10} className="bs-detail">
                          {v?.issues.length ? (
                            <ul style={{ marginLeft: 16 }}>
                              {v.issues.map((i, k) => <li key={k} className={i.level === 'error' ? 'bs-issue-error' : 'bs-issue-warning'}>{i.message}</li>)}
                            </ul>
                          ) : (
                            <div>All automatic checks passed for this row{t.isVerified ? ' and you marked it reviewed.' : '. Mark it reviewed once you have compared it with the PDF.'}</div>
                          )}
                          {t.rawText && <div className="bs-raw">Extracted text: {t.rawText}</div>}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="bs-pager">
          <div>
            Showing {filtered.length ? (page - 1) * pageSize + 1 : 0}–{Math.min(page * pageSize, filtered.length)} of {filtered.length}
            {filtered.length !== transactions.length ? ` (filtered from ${transactions.length})` : ''}
            {selectedCount ? ` · ${selectedCount} selected` : ''}
          </div>
          <div className="bs-actions" style={{ alignItems: 'center' }}>
            <select className="form-input" style={{ width: 'auto', padding: '5px 8px', fontSize: 12 }} value={pageSize} onChange={(e) => onPageSizeChange(Number(e.target.value))} aria-label="Rows per page">
              {PAGE_SIZES.map((n) => <option key={n} value={n}>{n} / page</option>)}
            </select>
            <button className="btn btn-secondary btn-sm" onClick={() => setPage(1)} disabled={page === 1}>«</button>
            <button className="btn btn-secondary btn-sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}>‹ Prev</button>
            <span>Page {page} / {pageCount}</span>
            <button className="btn btn-secondary btn-sm" onClick={() => setPage((p) => Math.min(pageCount, p + 1))} disabled={page === pageCount}>Next ›</button>
            <button className="btn btn-secondary btn-sm" onClick={() => setPage(pageCount)} disabled={page === pageCount}>»</button>
          </div>
        </div>
      </div>
    </div>
  );
}
