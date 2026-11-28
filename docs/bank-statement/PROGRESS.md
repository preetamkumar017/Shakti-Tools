# Bank Statement Converter — Progress

Branch: `feature/bank-statement-converter` · Start commit: `f062a62`

## Completed phases
- [x] M1 — Project inspection and implementation plan

## Pending
- [ ] M2 — UI skeleton and project integration
- [ ] M3 — PDF.js extraction engine
- [ ] M4 — Transaction normalization
- [ ] M5 — Parser framework (SBI/HDFC)
- [ ] M6 — Financial validation
- [ ] M7 — Transaction review UI
- [ ] M8 — Excel/CSV export
- [ ] M9 — PNB/ICICI/BOB parsers
- [ ] M10 — Print, history, regression testing

## Known bugs
- (pre-existing, not in scope) Cheque print leaves `<style id="cheque-print-positions">` with a cheque-sized `@page` in `<head>`; later A4 prints of other tools in the same session inherit it.

## Testing results
- None yet.

## Next action
M2: UI skeleton + registration in Sidebar/App/Dashboard.
