# email-102kb-check

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js >= 20](https://img.shields.io/badge/Node.js-%3E%3D20-339933.svg)](https://nodejs.org/)
[![Dependencies: 0](https://img.shields.io/badge/Dependencies-0-brightgreen.svg)](#)
[![Free Browser Tool](https://img.shields.io/badge/Browser%20Tool-MailForge%20102KB%20Checker-2563eb.svg)](https://mailforge-bjv.pages.dev/gmail-102kb-clipping-checker)

Zero-dependency Node.js 20+ CLI that catches Gmail 102 KB HTML clipping, `data:image` base64 bloat, Outlook Windows Flexbox/Grid layout bugs, and missing dark-mode tags in CI.

<p align="center">
  <img src="assets/demo-cli.gif" alt="email-102kb-check CLI catching a 115.18 KB bloated HTML receipt with base64 images, Flexbox/Grid CSS, and missing dark-mode tags, then passing welcome-clean.html at 12.15 KB in JSON mode" width="840" />
</p>

## Quick Start (Zero Install)

Run directly against the bundled `examples/` templates with Node 20+ (no `npm install` required):

```bash
# 1. Lint the bundled examples in strict CI mode (exits 1 on receipt-bloated.html)
node bin/email-102kb-check.mjs --strict ./examples/

# 2. Output structured JSON for CI pipelines (exits 0 on welcome-clean.html)
node bin/email-102kb-check.mjs --strict --json ./examples/welcome-clean.html

# 3. Enforce a custom raw UTF-8 KB ceiling
node bin/email-102kb-check.mjs --max-kb=80 ./examples/
```

On Windows PowerShell, pass a directory directly (`./examples/`) so the CLI scans `.html`/`.htm` files recursively. If you want to pass a glob pattern, expand it first:

```powershell
node bin/email-102kb-check.mjs --strict (Get-Item examples\*.html).FullName
```

Once published to npm, run via `npx`:

```bash
npx email-102kb-check --strict ./examples/
npx email-102kb-check --strict --json ./examples/welcome-clean.html
```

## Example Output

```text
[FAIL] examples/receipt-bloated.html - 115.18 KB (112.9% of Gmail 102 KB limit)
  ERROR: Exceeds max budget 102.00 KB (actual: 115.18 KB)
  ERROR: Contains 2 base64 data:image URI(s)
  ERROR: Found 3 CSS Flexbox/Grid declaration(s) outside @supports
  ERROR: Missing dark-mode meta tag or @media (prefers-color-scheme: dark)
[PASS] examples/welcome-clean.html - 12.15 KB (11.9% of Gmail 102 KB limit)
```

## Free Browser Companion (100% Client-Side, Zero Uploads)

Paste raw HTML into the free [MailForge Gmail 102KB Clipping Checker](https://mailforge-bjv.pages.dev/gmail-102kb-clipping-checker) to see exact UTF-8 byte breakdowns (`<style>` blocks, inline styles, base64 bloat, and extra whitespace) locally in your browser with no account or server upload.

<p align="center">
  <a href="https://mailforge-bjv.pages.dev/gmail-102kb-clipping-checker">
    <img src="assets/browser-preview.png" alt="MailForge Gmail 102KB Clipping Checker showing receipt-bloated.html at 115.18 KB (112.9% of Gmail 102 KB limit) with inline style and base64 byte breakdowns" width="840" />
  </a>
</p>

- **Gmail 102 KB Byte Checker:** [mailforge-bjv.pages.dev/gmail-102kb-clipping-checker](https://mailforge-bjv.pages.dev/gmail-102kb-clipping-checker)
- **HTML Email Minifier (keeps `<!--[if mso]>` tags intact):** [mailforge-bjv.pages.dev/html-email-minifier-under-102kb](https://mailforge-bjv.pages.dev/html-email-minifier-under-102kb)
- **Simulated Outlook & Dark-Mode Preview:** [mailforge-bjv.pages.dev/outlook-dark-mode-email-preview](https://mailforge-bjv.pages.dev/outlook-dark-mode-email-preview)
- **Visual Studio & 26 Pre-Tested Templates (6.9 to 9.8 KB):** [mailforge-bjv.pages.dev](https://mailforge-bjv.pages.dev/)

## GitHub Actions Example

```yaml
name: Email HTML Lint
on: [push, pull_request]
jobs:
  check-emails:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: node bin/email-102kb-check.mjs --strict ./examples/
```

## Flags & Exit Codes

- `--strict`: fail if any template exceeds **45 KB** (unless overridden by `--max-kb`), uses `display: flex` or `display: grid` outside `@supports`, or omits `<meta name="color-scheme">` / `@media (prefers-color-scheme: dark)`.
- `--max-kb=102`: set a custom positive raw UTF-8 byte ceiling in KB (default: `102`, matching Gmail's 104,448-byte clipping limit).
- `--json`: print machine-readable JSON (`ok`, `checked`, `failed`, and per-file `bytes`, `kb`, `gmailPct`, `errors`, `warnings`).
- **Exit codes:** `0` when all files pass, `1` when one or more HTML files fail validation, `2` on invalid flags, missing paths, or directories with no `.html`/`.htm` files.

## Caveats

- Raw UTF-8 HTML byte counts exclude MIME quoted-printable or base64 transfer-encoding overhead added later by your ESP (typically 10% to 33%). Use `--strict` (45 KB default cap) for transactional emails so final delivered MIME parts stay below 102 KB.

## License

MIT
