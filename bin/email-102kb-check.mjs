#!/usr/bin/env node
// email-102kb-check - Zero-dependency CLI for catching Gmail 102KB clipping,
// Outlook Word-engine Flexbox/Grid traps, and missing dark-mode tags in CI.
// Usage: email-102kb-check [--strict] [--json] [--max-kb=102] <file-or-dir...>

import { realpathSync } from 'node:fs';
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const encoder = new TextEncoder();

function utf8Bytes(str) {
  return encoder.encode(String(str ?? '')).length;
}

function fmtKb(bytes) {
  return `${(bytes / 1024).toFixed(2)} KB`;
}

function stripSupportsBlocks(css) {
  let out = '';
  let i = 0;
  const lower = css.toLowerCase();
  while (i < css.length) {
    const idx = lower.indexOf('@supports', i);
    if (idx === -1) {
      out += css.slice(i);
      break;
    }
    out += css.slice(i, idx);
    const open = css.indexOf('{', idx);
    if (open === -1) break;
    let depth = 1;
    let j = open + 1;
    while (j < css.length && depth > 0) {
      if (css[j] === '{') depth += 1;
      else if (css[j] === '}') depth -= 1;
      j += 1;
    }
    i = j;
  }
  return out;
}

export function inspectHtmlString(html, { maxBytes = 102 * 1024, strict = false, customMaxBytes = false } = {}) {
  const bytes = utf8Bytes(html);
  const errors = [];
  const warnings = [];

  if (bytes > maxBytes) {
    errors.push(`Exceeds max budget ${fmtKb(maxBytes)} (actual: ${fmtKb(bytes)})`);
  } else if (strict && !customMaxBytes && bytes > 45 * 1024) {
    errors.push(`Exceeds strict 45 KB transactional budget (actual: ${fmtKb(bytes)})`);
  }

  const base64Count = (html.match(/data:image\/[a-z0-9.+-]+;base64,/gi) || []).length;
  if (base64Count > 0) errors.push(`Contains ${base64Count} base64 data:image URI(s)`);

  let flexHits = 0;
  for (const m of html.matchAll(/\sstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
    const val = m[1] ?? m[2] ?? '';
    if (/\bdisplay\s*:\s*(?:inline-)?(?:flex|grid)\b/i.test(val)) flexHits += 1;
  }
  for (const m of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) {
    const clean = stripSupportsBlocks(m[1] || '');
    const hits = clean.match(/\bdisplay\s*:\s*(?:inline-)?(?:flex|grid)\b/gi);
    if (hits) flexHits += hits.length;
  }
  if (flexHits > 0) {
    (strict ? errors : warnings).push(`Found ${flexHits} CSS Flexbox/Grid declaration(s) outside @supports`);
  }

  const hasDarkMeta = /name\s*=\s*["']color-scheme["']/i.test(html);
  const hasDarkMedia = /@media\s*\(\s*prefers-color-scheme\s*:\s*dark\s*\)/i.test(html);
  if (!hasDarkMeta || !hasDarkMedia) {
    (strict ? errors : warnings).push('Missing dark-mode meta tag or @media (prefers-color-scheme: dark)');
  }

  return {
    bytes,
    kb: Number((bytes / 1024).toFixed(2)),
    gmailPct: Number(((bytes / (102 * 1024)) * 100).toFixed(1)),
    ok: errors.length === 0,
    errors,
    warnings
  };
}

async function collectHtmlFiles(targets) {
  const files = [];
  for (const target of targets) {
    const s = await stat(target);
    if (s.isDirectory()) {
      const entries = await readdir(target, { withFileTypes: true });
      entries.sort((a, b) => a.name.localeCompare(b.name));
      for (const e of entries) {
        const full = path.join(target, e.name);
        if (e.isDirectory()) files.push(...(await collectHtmlFiles([full])));
        else if (/\.html?$/i.test(e.name)) files.push(full);
      }
    } else {
      files.push(target);
    }
  }
  return files;
}

async function main() {
  const args = process.argv.slice(2);
  let strict = false;
  let jsonOut = false;
  let maxKb = 102;
  let customMaxBytes = false;
  const targets = [];

  for (const arg of args) {
    if (arg === '--strict') strict = true;
    else if (arg === '--json') jsonOut = true;
    else if (arg === '--help' || arg === '-h') {
      console.log('Usage: email-102kb-check [--strict] [--json] [--max-kb=102] <file-or-dir...>');
      process.exit(0);
    } else if (arg.startsWith('--max-kb=')) {
      const rawVal = arg.slice('--max-kb='.length).trim();
      const parsed = Number(rawVal);
      if (!rawVal || !Number.isFinite(parsed) || parsed <= 0) {
        console.error(`Error: invalid --max-kb value "${rawVal}". Expected a positive number (e.g. --max-kb=45).`);
        process.exit(2);
      }
      maxKb = parsed;
      customMaxBytes = true;
    } else if (arg.startsWith('-')) {
      console.error(`Error: unknown option "${arg}". Run with --help for usage.`);
      process.exit(2);
    } else {
      targets.push(arg);
    }
  }

  if (targets.length === 0) {
    console.error('Error: pass at least one .html file or directory.');
    process.exit(2);
  }

  const files = await collectHtmlFiles(targets);
  if (files.length === 0) {
    if (jsonOut) {
      console.log(JSON.stringify({ ok: false, checked: 0, failed: 0, error: 'No .html or .htm files found.', results: [] }, null, 2));
    } else {
      console.error('Error: no .html or .htm files found in the provided paths.');
    }
    process.exit(2);
  }

  const results = [];
  let failed = 0;

  for (const file of files) {
    const raw = await readFile(file, 'utf8');
    const report = inspectHtmlString(raw, {
      maxBytes: Math.round(maxKb * 1024),
      strict,
      customMaxBytes
    });
    if (!report.ok) failed += 1;
    results.push({ file, ...report });
  }

  if (jsonOut) {
    console.log(JSON.stringify({ ok: failed === 0, checked: results.length, failed, results }, null, 2));
  } else {
    for (const r of results) {
      const icon = r.ok ? 'PASS' : 'FAIL';
      console.log(`[${icon}] ${r.file} - ${r.kb} KB (${r.gmailPct}% of Gmail 102 KB limit)`);
      for (const e of r.errors) console.log(`  ERROR: ${e}`);
      for (const w of r.warnings) console.log(`  WARN:  ${w}`);
    }
  }

  process.exit(failed === 0 ? 0 : 1);
}

const isDirectRun = (() => {
  if (!process.argv[1]) return false;
  const selfPath = fileURLToPath(import.meta.url);
  try {
    return realpathSync(process.argv[1]) === realpathSync(selfPath);
  } catch {
    return path.resolve(process.argv[1]) === path.resolve(selfPath);
  }
})();

if (isDirectRun) {
  main().catch((err) => {
    console.error(err?.message || err);
    process.exit(2);
  });
}
