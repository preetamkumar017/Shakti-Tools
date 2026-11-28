import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Same security headers as public/.htaccess (production). Mirrored on `vite preview`
// so the Content-Security-Policy can be checked locally before deploying. Keep in sync.
const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; " +
    "img-src 'self' data: blob:; worker-src 'self' blob:; connect-src 'self' blob: data:; object-src 'none'; " +
    "base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
};

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173
    // Dev server listens on localhost only. To test on a phone on the same Wi-Fi,
    // run `npm run dev -- --host` temporarily.
  },
  preview: {
    port: 4173,
    headers: SECURITY_HEADERS
  },
  build: {
    outDir: 'dist',
    minify: 'esbuild',
    sourcemap: false,
    // pdf.js and SheetJS (~500 kB each) are lazy-loaded only inside the Bank Statement tool.
    chunkSizeWarningLimit: 550
  }
});
