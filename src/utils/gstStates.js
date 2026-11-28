/**
 * GST state / union-territory codes (first two digits of a GSTIN).
 * `ut: true` marks UTs without a legislature, where the state component is UTGST.
 * Codes 25 (old Daman & Diu) and 28 (pre-2014 Andhra Pradesh) are retired and omitted.
 */
export const GST_STATES = [
  { code: '01', name: 'Jammu & Kashmir' },
  { code: '02', name: 'Himachal Pradesh' },
  { code: '03', name: 'Punjab' },
  { code: '04', name: 'Chandigarh', ut: true },
  { code: '05', name: 'Uttarakhand' },
  { code: '06', name: 'Haryana' },
  { code: '07', name: 'Delhi' },
  { code: '08', name: 'Rajasthan' },
  { code: '09', name: 'Uttar Pradesh' },
  { code: '10', name: 'Bihar' },
  { code: '11', name: 'Sikkim' },
  { code: '12', name: 'Arunachal Pradesh' },
  { code: '13', name: 'Nagaland' },
  { code: '14', name: 'Manipur' },
  { code: '15', name: 'Mizoram' },
  { code: '16', name: 'Tripura' },
  { code: '17', name: 'Meghalaya' },
  { code: '18', name: 'Assam' },
  { code: '19', name: 'West Bengal' },
  { code: '20', name: 'Jharkhand' },
  { code: '21', name: 'Odisha' },
  { code: '22', name: 'Chhattisgarh' },
  { code: '23', name: 'Madhya Pradesh' },
  { code: '24', name: 'Gujarat' },
  { code: '26', name: 'Dadra & Nagar Haveli and Daman & Diu', ut: true },
  { code: '27', name: 'Maharashtra' },
  { code: '29', name: 'Karnataka' },
  { code: '30', name: 'Goa' },
  { code: '31', name: 'Lakshadweep', ut: true },
  { code: '32', name: 'Kerala' },
  { code: '33', name: 'Tamil Nadu' },
  { code: '34', name: 'Puducherry' },
  { code: '35', name: 'Andaman & Nicobar Islands', ut: true },
  { code: '36', name: 'Telangana' },
  { code: '37', name: 'Andhra Pradesh' },
  { code: '38', name: 'Ladakh', ut: true },
  { code: '96', name: 'Foreign Country (Export)' },
  { code: '97', name: 'Other Territory' }
];

const BY_CODE = new Map(GST_STATES.map((s) => [s.code, s]));

export const findGstState = (code) => BY_CODE.get(String(code ?? '').padStart(2, '0')) || null;

/** Label for the state half of an intra-state split: 'SGST' or 'UTGST'. */
export const stateTaxLabel = (code) => (findGstState(code)?.ut ? 'UTGST' : 'SGST');

const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const CHARSET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** GSTIN check character (mod-36 algorithm used by GSTN). */
function gstinCheckChar(first14) {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const v = CHARSET.indexOf(first14[i]);
    const p = v * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(p / 36) + (p % 36);
  }
  return CHARSET[(36 - (sum % 36)) % 36];
}

/**
 * @returns {{ valid: boolean, empty: boolean, stateCode: string|null, message: string }}
 */
export function validateGstin(raw) {
  const g = String(raw ?? '').trim().toUpperCase();
  if (!g) return { valid: false, empty: true, stateCode: null, message: '' };
  if (g.length !== 15) return { valid: false, empty: false, stateCode: null, message: 'GSTIN must be 15 characters.' };
  if (!GSTIN_RE.test(g)) return { valid: false, empty: false, stateCode: null, message: 'GSTIN format looks wrong (e.g. 07ABCDE1234F1Z5).' };
  const stateCode = g.slice(0, 2);
  if (!findGstState(stateCode)) return { valid: false, empty: false, stateCode: null, message: `Unknown GST state code "${stateCode}".` };
  if (gstinCheckChar(g.slice(0, 14)) !== g[14]) return { valid: false, empty: false, stateCode, message: 'GSTIN check digit does not match — please re-check for a typo.' };
  return { valid: true, empty: false, stateCode, message: '' };
}
