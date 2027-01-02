#!/usr/bin/env node
/**
 * ORBIT Phase 7 Performance & Client Bundle Secret-Leak Budget Gate.
 * Runs after `npm run build` to verify:
 * 1. Compiled client JS & CSS chunks stay within gzipped performance budgets.
 * 2. Zero server-only secret identifiers or credential prefixes leaked into `.next/static/`.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const NEXT_STATIC_DIR = path.resolve(process.cwd(), '.next', 'static');
const MAX_SINGLE_JS_GZIP_BYTES = 120 * 1024; // 120 KiB gzipped per client chunk
const MAX_SINGLE_CSS_GZIP_BYTES = 40 * 1024; // 40 KiB gzipped per CSS file
const MAX_TOTAL_JS_GZIP_BYTES = 700 * 1024; // 700 KiB gzipped across ALL 73 app routes combined

const FORBIDDEN_BUNDLE_PATTERNS = [
  { name: 'Supabase Secret Key prefix', regex: /\bsb_secret_[A-Za-z0-9_-]{6,}/ },
  { name: 'SUPABASE_SECRET_KEY env reference', regex: /\bSUPABASE_SECRET_KEY\b/ },
  { name: 'GEMINI_API_KEY env reference', regex: /\bGEMINI_API_KEY\b/ },
  { name: 'OPENAI_API_KEY env reference', regex: /\bOPENAI_API_KEY\b/ },
  { name: 'RAZORPAY_KEY_SECRET env reference', regex: /\bRAZORPAY_KEY_SECRET\b/ },
  { name: 'RAZORPAY_WEBHOOK_SECRET env reference', regex: /\bRAZORPAY_WEBHOOK_SECRET\b/ },
  { name: 'STRIPE_SECRET_KEY env reference', regex: /\bSTRIPE_SECRET_KEY\b/ },
  { name: 'STRIPE_WEBHOOK_SECRET env reference', regex: /\bSTRIPE_WEBHOOK_SECRET\b/ },
  { name: 'ACCOUNT_DELETION_HMAC_KEY env reference', regex: /\bACCOUNT_DELETION_HMAC_KEY\b/ },
  { name: 'CRON_SECRET env reference', regex: /\bCRON_SECRET\b/ },
  { name: 'ORBIT_ADMIN_EMAILS env reference', regex: /\bORBIT_ADMIN_EMAILS\b/ },
  { name: 'Admin client symbol', regex: /\bcreateSupabaseAdminClient\b/ },
  { name: 'Google AI API key prefix', regex: /\bAIza[0-9A-Za-z_-]{20,}/ },
  { name: 'OpenAI live key prefix', regex: /\bsk-proj-[A-Za-z0-9_-]{12,}/ },
  { name: 'Stripe live key prefix', regex: /\bsk_live_[A-Za-z0-9]{12,}/ },
  { name: 'Razorpay live key prefix', regex: /\brzp_live_[A-Za-z0-9]{10,}/ },
];

function walkFiles(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results;
}

function fmtKiB(bytes) {
  return `${(bytes / 1024).toFixed(1)} KiB`;
}

if (!fs.existsSync(NEXT_STATIC_DIR)) {
  console.error(`ERROR: ${NEXT_STATIC_DIR} not found. Run "npm run build" before "npm run check:budgets".`);
  process.exit(1);
}

const files = walkFiles(NEXT_STATIC_DIR);
const jsChunks = [];
const cssFiles = [];
const secretFindings = [];

for (const filePath of files) {
  const rel = path.relative(NEXT_STATIC_DIR, filePath);
  const buf = fs.readFileSync(filePath);
  const gzipSize = zlib.gzipSync(buf, { level: 6 }).length;

  if (filePath.endsWith('.js') || filePath.endsWith('.mjs')) {
    jsChunks.push({ rel, raw: buf.length, gzip: gzipSize });
  } else if (filePath.endsWith('.css')) {
    cssFiles.push({ rel, raw: buf.length, gzip: gzipSize });
  }

  if (filePath.endsWith('.js') || filePath.endsWith('.mjs') || filePath.endsWith('.css') || filePath.endsWith('.json')) {
    const text = buf.toString('utf8');
    for (const rule of FORBIDDEN_BUNDLE_PATTERNS) {
      if (rule.regex.test(text)) {
        secretFindings.push({ file: rel, rule: rule.name });
      }
    }
  }
}

jsChunks.sort((a, b) => b.gzip - a.gzip);
cssFiles.sort((a, b) => b.gzip - a.gzip);

const totalJsRaw = jsChunks.reduce((acc, item) => acc + item.raw, 0);
const totalJsGzip = jsChunks.reduce((acc, item) => acc + item.gzip, 0);
const largestJs = jsChunks[0] ?? { rel: 'none', raw: 0, gzip: 0 };
const largestCss = cssFiles[0] ?? { rel: 'none', raw: 0, gzip: 0 };

console.log('ORBIT Build Budget & Bundle Security Audit');
console.log('------------------------------------------');
console.log(`Client JS chunks: ${jsChunks.length} files`);
console.log(`  Total JS:       ${fmtKiB(totalJsRaw)} raw / ${fmtKiB(totalJsGzip)} gzip (budget <= ${fmtKiB(MAX_TOTAL_JS_GZIP_BYTES)})`);
console.log(`  Largest JS:     ${largestJs.rel} — ${fmtKiB(largestJs.raw)} raw / ${fmtKiB(largestJs.gzip)} gzip (budget <= ${fmtKiB(MAX_SINGLE_JS_GZIP_BYTES)})`);
console.log(`Client CSS files: ${cssFiles.length} files`);
console.log(`  Largest CSS:    ${largestCss.rel} — ${fmtKiB(largestCss.raw)} raw / ${fmtKiB(largestCss.gzip)} gzip (budget <= ${fmtKiB(MAX_SINGLE_CSS_GZIP_BYTES)})`);
console.log(`Secret leaks:     ${secretFindings.length}`);

const failures = [];

if (largestJs.gzip > MAX_SINGLE_JS_GZIP_BYTES) {
  failures.push(
    `Largest JS chunk ${largestJs.rel} (${fmtKiB(largestJs.gzip)} gzip) exceeds ${fmtKiB(MAX_SINGLE_JS_GZIP_BYTES)} budget.`,
  );
}
if (totalJsGzip > MAX_TOTAL_JS_GZIP_BYTES) {
  failures.push(
    `Total emitted client JS (${fmtKiB(totalJsGzip)} gzip) exceeds ${fmtKiB(MAX_TOTAL_JS_GZIP_BYTES)} budget.`,
  );
}
if (largestCss.gzip > MAX_SINGLE_CSS_GZIP_BYTES) {
  failures.push(
    `Largest CSS file ${largestCss.rel} (${fmtKiB(largestCss.gzip)} gzip) exceeds ${fmtKiB(MAX_SINGLE_CSS_GZIP_BYTES)} budget.`,
  );
}
for (const finding of secretFindings) {
  failures.push(`Secret/server-only pattern "${finding.rule}" found in client bundle: ${finding.file}`);
}

if (failures.length > 0) {
  console.error('\nBUDGET / SECURITY GATE FAILED:');
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}

console.log('\nPASS: All performance budgets and client-bundle security checks succeeded.');
