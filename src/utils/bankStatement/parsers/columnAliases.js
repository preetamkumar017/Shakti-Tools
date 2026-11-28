/**
 * Generic column-header vocabulary used across Indian bank statements.
 * Values are normalised keys (lower-case alphanumerics only, see normKey()).
 *
 * This is general banking vocabulary, not a claim about any one bank's layout.
 * Bank modules may add aliases via `extraAliases` once verified on real samples.
 */
export const COLUMN_ALIASES = {
  txnDate: ['transactiondate', 'txndate', 'trandate', 'txndt', 'trandt', 'tranxdate', 'postingdate', 'postdate', 'bookingdate', 'date'],
  valueDate: ['valuedate', 'valuedt', 'valdate', 'valdt'],
  narration: ['narration', 'description', 'particulars', 'transactionremarks', 'transactiondetails', 'transactiondescription', 'transactionparticulars', 'details', 'remarks'],
  reference: ['chqrefno', 'chequerefno', 'refnochequeno', 'refchqno', 'chqrefnumber', 'chequeno', 'chqno', 'chequenumber', 'instrumentno', 'instrno', 'refno', 'referenceno', 'referencenumber', 'reference', 'utrno', 'utr'],
  debit: ['withdrawalamt', 'withdrawalamount', 'withdrawalamountinr', 'withdrawals', 'withdrawal', 'debitamount', 'debitamt', 'debits', 'debit'],
  credit: ['depositamt', 'depositamount', 'depositamountinr', 'deposits', 'deposit', 'creditamount', 'creditamt', 'credits', 'credit'],
  amount: ['transactionamount', 'txnamount', 'amountinr', 'amount', 'amt'],
  drcr: ['drcr', 'crdr', 'debitcredit', 'dc', 'type'],
  balance: ['closingbalance', 'runningbalance', 'balanceinr', 'balanceamount', 'availablebalance', 'balance', 'bal']
};

export const NUMERIC_COLUMNS = ['debit', 'credit', 'amount', 'balance'];
