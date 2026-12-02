# verapdf-ada-ci

> **Zero-dependency CLI & GitHub Action for PDF/UA-1 & ADA Title II accessibility audits powered by official veraPDF 1.30.4.**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Engine: veraPDF 1.30.4](https://img.shields.io/badge/Engine-veraPDF%201.30.4-green.svg)](https://verapdf.org)
[![Standard: ISO 14289--1](https://img.shields.io/badge/Standard-ISO%2014289--1%20(PDF%2FUA--1)-orange.svg)](https://www.pdfa.org/resource/iso-14289-1-pdfua-1/)
[![Dependencies: 0](https://img.shields.io/badge/Dependencies-0%20external-brightgreen.svg)](package.json)

---

## BLUF (Bottom Line Up Front)

`verapdf-ada-ci` provides automated, deterministic PDF accessibility testing for continuous integration (CI/CD) pipelines and local terminal workflows. It recursively audits directories of PDFs against **ISO 14289-1 (PDF/UA-1)** using an isolated child process invocation of official **veraPDF 1.30.4** under an elected **MPL-2.0** license. 

- **Zero npm dependencies**: Built strictly on Node.js standard libraries (`node:fs`, `node:child_process`, `node:path`).
- **Zero shell injection**: Invokes veraPDF via binary array argument vectors with `shell: false`, safely handling filenames with special characters, spaces, and shell meta-tokens.
- **Rich CI reporting**: Generates native GitHub Actions Markdown Step Summaries with clause-level diagnostics, table summaries, and exit code `1` upon compliance failures.

---

## Regulatory Background: ADA Title II & Section 504

On April 24, 2024, the United States Department of Justice (DOJ) published its landmark Final Rule under **Title II of the Americans with Disabilities Act (28 CFR Part 35 § 35.200)**: *Nondiscrimination on the Basis of Disability in State and Local Government Services; Accessibility of Web Information and Services of State and Local Government Entities*.

### Mandatory Compliance Timelines
- **State & Local Governments, Municipalities, and School Districts (Population ≥ 50,000)**: Must ensure all public digital documents, forms, notices, and meeting minutes meet **WCAG 2.1 Level AA** and **PDF/UA-1** technical standards by **April 26, 2027** (DOJ Title II Final Rule, 91 Fed. Reg. 20902).
- **Small Public Entities, Special Districts, and Rural Towns (Population < 50,000)**: Mandatory enforcement takes effect **April 26, 2028** (DOJ Title II Final Rule, 91 Fed. Reg. 20902).
- **Higher Education & Healthcare (HHS Section 504)**: Recipients of federal financial assistance under Section 504 of the Rehabilitation Act must meet equivalent accessibility standards across all public PDF assets by **May 11, 2027** (HHS Final Rule, 89 Fed. Reg. 40066).

Un-remediated PDFs hosted on public portals risk Department of Justice audits, administrative complaints, and civil litigation. Integrating automated validation into your publication workflows ensures non-compliant documents are caught and remediated before going live.

---

## Quick Start

### 1. Run Instantly with NPX (Zero Install)

```bash
# Audit a single PDF file
npx verapdf-ada-ci ./public-notices/agenda-2027.pdf

# Recursively audit an entire directory
npx verapdf-ada-ci --dir ./public-documents

# Output machine-readable JSON for downstream reporting
npx verapdf-ada-ci --dir ./reports --json
```

### 2. Local Installation

```bash
# Install as a project developer dependency
npm install --save-dev verapdf-ada-ci

# Or install globally for terminal use
npm install -g verapdf-ada-ci
```

---

## GitHub Action Usage

Integrate automated PDF compliance gating into your repository with `action.yml`. Every pull request or push modifying PDFs will be validated with veraPDF 1.30.4.

### Example Workflow: `.github/workflows/ada-audit.yml`

```yaml
name: ADA Title II PDF/UA-1 Compliance Gate

on:
  push:
    branches: [main]
    paths:
      - "**.pdf"
      - "docs/**"
  pull_request:
    branches: [main]
    paths:
      - "**.pdf"
      - "docs/**"
  workflow_dispatch:

permissions:
  contents: read

jobs:
  audit-documents:
    name: Audit Public PDFs
    runs-on: ubuntu-latest
    steps:
      - name: Checkout Source
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: "20"

      - name: Audit PDFs with veraPDF 1.30.4
        uses: validpdfua/verapdf-ada-ci@v1
        with:
          path: "./docs"
          flavour: "ua1"
          max-fail: "0"
```

### Action Inputs

| Input | Description | Default | Required |
| :--- | :--- | :---: | :---: |
| `path` | Path to directory or specific PDF file to scan | `.` | No |
| `flavour` | Validation profile (`ua1` for PDF/UA-1, `ua2` for PDF/UA-2, `1b`, `2b`) | `ua1` | No |
| `max-fail` | Allowed failing files before failing the step with exit code 1 | `0` | No |
| `verapdf-version` | Official veraPDF release version to auto-install | `1.30.4` | No |

---

## CLI Options Reference

```
verapdf-ada-ci [options] [files-or-directories...]

OPTIONS:
  -d, --dir <path>          Directory containing PDF files to recursively scan
  -f, --flavour <profile>   Validation profile flavour (default: ua1; PDF/UA-1)
  --verapdf-bin <path>      Explicit path to veraPDF executable (auto-detected if omitted)
  --max-fail <n>            Maximum allowed failing files before returning exit code 1 (default: 0)
  --json                    Output structured audit results in JSON format to stdout
  --summary-file <path>     Write GitHub Actions Markdown Step Summary to specified file
  --silent                  Suppress standard CLI table output (useful in piped automation)
  -v, --version             Display version information
  -h, --help                Display command usage
```

---

## Common ISO 14289-1 Failure Clauses & Remediation Reference

When `verapdf-ada-ci` detects non-compliant PDFs, it reports specific failed clauses from **ISO 14289-1:2014**. Below is an index of frequent violations, their root causes, and corrective actions:

| Clause | Category | Technical Description | Root Cause & Remediation |
| :--- | :--- | :--- | :--- |
| **6.2** | Marked PDF | `MarkInfo` dictionary missing or `Marked` flag is false | Document was exported without accessibility tagging enabled. Tagging tree structure must be established. |
| **7.1** | Structure Hierarchy | Missing `StructTreeRoot` entry or untagged content items | Raw visual content (paragraphs, headings) exists outside semantic tags. Structure tree must envelop all real content. |
| **7.2** | Natural Language | Natural language for document catalog or spans cannot be determined | Missing `/Lang` metadata (e.g. `en-US`). Document catalog must declare primary language, and foreign phrases must be marked with span language tags. |
| **7.3** | Headings | Logical heading levels skipped (e.g., `<H1>` directly to `<H3>`) | Assistive technology navigation breaks when heading hierarchy is inconsistent. Remediate heading sequences sequentially. |
| **7.5** | Data Tables | Missing `<TH>` header cells or missing explicit column/row `Scope` | Complex tabular data lacks screen-reader header association. Wrap header rows in `<TH>` with `Scope="Both" / "Column"`. |
| **7.18** | Graphics & Figures | Figure tags lack alternative text (`/Alt`) or decorative elements lack `/Artifact` | Visual graphics require concise, descriptive alt text. Decorative rules, background gradients, and spacer lines must be marked as Artifacts. |
| **7.21** | Font Embedding | Font programs are unembedded or lack `ToUnicode` mapping | Using standard system fonts (Arial, Times New Roman, Helvetica) without embedding font programs. Embed font subsets with complete unicode character mappings. |

---

## Automated Remediation & Validation Assistance

If your automated CI audit detects failing documents, manual remediation in legacy PDF editors can take hours per document. Explore automated tools and resources:

- **Automated Zero-Layout-Shift PDF/UA-1 Remediation**:  
  Upload un-tagged, scanned, or non-compliant public documents for automated ISO 14289-1 structure tagging, OCR text layer generation, and official veraPDF machine validation certificates:  
  -> [https://validpdfua.com/?ref=verapdf-ada-ci](https://validpdfua.com/?ref=verapdf-ada-ci)

- **Fix Untagged Documents & Structure Trees**:  
  Detailed technical guides on resolving `StructTreeRoot` and `MarkInfo` violations across municipal agenda packets and forms:  
  -> [https://validpdfua.com/fix-untagged-pdf?ref=verapdf-ada-ci](https://validpdfua.com/fix-untagged-pdf?ref=verapdf-ada-ci)

- **Free PAC PDF Accessibility Checker for macOS**:  
  Free, instant in-browser visual structure tree inspector and screen-reader preview for Mac users (who cannot run Windows-only PAC 2024 natively):  
  -> [https://validpdfua.com/pac-pdf-checker-mac?ref=verapdf-ada-ci](https://validpdfua.com/pac-pdf-checker-mac?ref=verapdf-ada-ci)

---

## Security & Architecture

### Isolated Subprocess Invocation
`verapdf-ada-ci` strictly avoids running veraPDF within Node.js process memory. It interacts with the official veraPDF distribution exclusively via `child_process.spawnSync`:
1. **Zero Shell Evaluation**: `shell: false` is enforced on all OS calls. File paths and arguments are passed as discrete array items directly to the operating system `execve` system call. Filenames containing quotes, spaces, semi-colons, or shell evaluation sequences (`$(...)`, `` `...` ``) cannot execute shell commands.
2. **Buffer Protection**: Process stdout is capped with high-capacity buffers to prevent memory overflow on large multi-megabyte audit reports.

### License Pureness (No GPL Viral Risk)
- The `verapdf-ada-ci` wrapper is published under the **MIT License**.
- External veraPDF execution is dual-licensed under GPL-3.0+ and **MPL-2.0**. This package explicitly elects the **Mozilla Public License 2.0 (MPL-2.0)**.
- No GPL code is compiled, linked, or bundled into this package.

---

## Contributing & Development

```bash
# Run unit and integration tests (executes real veraPDF 1.30.4)
npm test
```

---

## Disclaimer

**Important Legal & Technical Disclaimer**: `verapdf-ada-ci` and its affiliated service ValidPDFUA provide automated machine validation reports and technical remediation strictly against the machine-testable clauses of the ISO 14289-1 (PDF/UA-1) and WCAG 2.1 Level AA specifications. This software, its reports, and related documentation do not constitute legal advice, formal accessibility certifications, or a guarantee of legal compliance under Title II of the Americans with Disabilities Act (ADA), Section 504/508 of the Rehabilitation Act, or any state or federal regulations. Entities remain solely responsible for conducting required human expert reviews and ensuring legal compliance.

*veraPDF is a registered trademark of the Open Preservation Foundation and the PDF Association. `verapdf-ada-ci` is an independent open-source tool and is not officially endorsed by or affiliated with the veraPDF Consortium. All trademarks are the property of their respective owners.*
