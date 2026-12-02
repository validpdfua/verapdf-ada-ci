#!/usr/bin/env node

/**
 * verapdf-ada-ci — Zero-dependency CLI & GitHub Action for PDF/UA-1 & ADA Title II accessibility audits.
 * Powered by official veraPDF 1.30.4 via isolated subprocess execution (MPL-2.0).
 *
 * Licensed under the MIT License.
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { spawnSync } from "node:child_process";

const VERSION = "1.0.0";
const AUDIT_URL = "https://validpdfua.com/?ref=verapdf-ada-ci";
const UNTAGGED_URL = "https://validpdfua.com/fix-untagged-pdf?ref=verapdf-ada-ci";
const PAC_MAC_URL = "https://validpdfua.com/pac-pdf-checker-mac?ref=verapdf-ada-ci";

function printUsage() {
  console.log(`
verapdf-ada-ci v${VERSION}
Zero-dependency PDF/UA-1 & ADA Title II accessibility audit tool.

USAGE:
  verapdf-ada-ci [options] [files-or-directories...]
  npx verapdf-ada-ci --dir ./docs
  verapdf-ada-ci file1.pdf file2.pdf

OPTIONS:
  -d, --dir <path>          Directory containing PDF files to recursively scan
  -f, --flavour <profile>   veraPDF validation flavour (default: ua1; values: ua1, ua2, 1b, 2b, etc.)
  --verapdf-bin <path>      Path to veraPDF CLI binary (auto-detected if omitted)
  --max-fail <n>            Maximum allowed failing files before returning exit code 1 (default: 0)
  --json                    Output structured audit results in JSON format
  --summary-file <path>     Write GitHub Actions Markdown Step Summary to specified file
  --silent                  Suppress non-error stdout logging (useful in custom scripts)
  -v, --version             Show CLI version
  -h, --help                Show this help message

REMEDIATION & ADA TITLE II GUIDANCE:
  - Full PDF/UA-1 Audit & Remediation: ${AUDIT_URL}
  - Fix Untagged & Structure Violations: ${UNTAGGED_URL}
  - PAC PDF Accessibility Checker for Mac: ${PAC_MAC_URL}
`);
}

function parseCliArgs(argv) {
  const args = argv.slice(2);
  const options = {
    dir: null,
    flavour: "ua1",
    verapdfBin: null,
    maxFail: 0,
    json: false,
    summaryFile: process.env.GITHUB_STEP_SUMMARY || null,
    silent: false,
    targets: [],
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "-h" || arg === "--help") {
      printUsage();
      process.exit(0);
    }
    if (arg === "-v" || arg === "--version") {
      console.log(`verapdf-ada-ci v${VERSION}`);
      process.exit(0);
    }
    if (arg === "-d" || arg === "--dir") {
      if (i + 1 < args.length) {
        options.dir = args[++i];
      }
    } else if (arg.startsWith("--dir=")) {
      options.dir = arg.slice(6);
    } else if (arg === "-f" || arg === "--flavour") {
      if (i + 1 < args.length) {
        options.flavour = args[++i];
      }
    } else if (arg.startsWith("--flavour=")) {
      options.flavour = arg.slice(10);
    } else if (arg === "--verapdf-bin") {
      if (i + 1 < args.length) {
        options.verapdfBin = args[++i];
      }
    } else if (arg.startsWith("--verapdf-bin=")) {
      options.verapdfBin = arg.slice(14);
    } else if (arg === "--max-fail") {
      if (i + 1 < args.length) {
        options.maxFail = parseInt(args[++i], 10) || 0;
      }
    } else if (arg.startsWith("--max-fail=")) {
      options.maxFail = parseInt(arg.slice(11), 10) || 0;
    } else if (arg === "--json") {
      options.json = true;
    } else if (arg === "--summary-file") {
      if (i + 1 < args.length) {
        options.summaryFile = args[++i];
      }
    } else if (arg.startsWith("--summary-file=")) {
      options.summaryFile = arg.slice(15);
    } else if (arg === "--silent") {
      options.silent = true;
    } else if (!arg.startsWith("-")) {
      options.targets.push(arg);
    }
  }

  return options;
}

function resolveVerapdfBin(customPath) {
  if (customPath) {
    if (fs.existsSync(customPath)) {
      return customPath;
    }
    throw new Error(`Custom veraPDF binary not found at: ${customPath}`);
  }

  const isWin = process.platform === "win32";
  const whichCmd = isWin ? "where" : "which";
  try {
    const res = spawnSync(whichCmd, ["verapdf"], { encoding: "utf8", shell: false });
    if (res.status === 0 && res.stdout) {
      const firstLine = res.stdout.trim().split(/\r?\n/)[0].trim();
      if (firstLine && fs.existsSync(firstLine)) {
        return firstLine;
      }
    }
  } catch {}

  const candidates = isWin
    ? [
        "C:\\Program Files\\veraPDF\\verapdf.bat",
        "C:\\veraPDF\\verapdf.bat",
        path.join(process.env.LOCALAPPDATA || "", "Programs", "veraPDF", "verapdf.bat"),
      ]
    : [
        "/opt/homebrew/bin/verapdf",
        "/usr/local/bin/verapdf",
        "/opt/verapdf/verapdf",
        "/usr/bin/verapdf",
        path.join(process.env.HOME || "", ".local/bin/verapdf"),
      ];

  for (const c of candidates) {
    if (c && fs.existsSync(c)) {
      return c;
    }
  }

  return "verapdf";
}

function collectPdfFiles(targetPaths, rootDir) {
  const pdfSet = new Set();

  function scanDir(dir) {
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (e) {
      console.error(`Warning: Unable to read directory "${dir}": ${e.message}`);
      return;
    }
    for (const ent of entries) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        scanDir(full);
      } else if (ent.isFile() && ent.name.toLowerCase().endsWith(".pdf")) {
        pdfSet.add(path.resolve(full));
      }
    }
  }

  if (rootDir) {
    if (fs.existsSync(rootDir)) {
      const stat = fs.statSync(rootDir);
      if (stat.isDirectory()) {
        scanDir(rootDir);
      } else if (stat.isFile() && rootDir.toLowerCase().endsWith(".pdf")) {
        pdfSet.add(path.resolve(rootDir));
      }
    } else {
      console.error(`Warning: Specified directory "${rootDir}" does not exist.`);
    }
  }

  for (const target of targetPaths) {
    if (fs.existsSync(target)) {
      const stat = fs.statSync(target);
      if (stat.isDirectory()) {
        scanDir(target);
      } else if (stat.isFile() && target.toLowerCase().endsWith(".pdf")) {
        pdfSet.add(path.resolve(target));
      }
    } else {
      console.error(`Warning: Target path "${target}" does not exist.`);
    }
  }

  return Array.from(pdfSet).sort();
}

function classifyClause(clause, description) {
  const c = String(clause || "").trim();
  const d = String(description || "").toLowerCase();

  // Strict ISO 14289-1 Clause Hierarchy
  if (c.startsWith("7.21") || d.includes("font program") || d.includes("tounicode")) {
    return { category: "Font Embedding", title: "Font Programs & Unicode Mapping (Clause 7.21)" };
  }
  if (c.startsWith("7.18") || c.startsWith("7.19") || c.startsWith("7.20") || d.includes("alternative text") || d.includes("figure")) {
    return { category: "Graphics & Alternative Text", title: "Figure & Graphics Alt Text (Clause 7.18)" };
  }
  if (c.startsWith("7.5") || d.includes("table header") || d.includes("header cell") || d.includes("th element")) {
    return { category: "Data Tables", title: "Table Structure & TH Scope (Clause 7.5)" };
  }
  if (c.startsWith("7.6") || d.includes("list element") || d.includes("list item")) {
    return { category: "Lists", title: "List Hierarchy & Labels (Clause 7.6)" };
  }
  if (c.startsWith("7.3") || d.includes("heading level") || d.includes("h1") || d.includes("h2")) {
    return { category: "Heading Structure", title: "Heading Hierarchy & Semantics (Clause 7.3)" };
  }
  if (c.startsWith("7.4") || d.includes("reading order")) {
    return { category: "Reading Order", title: "Logical Reading Order (Clause 7.4)" };
  }
  if (c.startsWith("7.2") || d.includes("natural language") || d.includes("catalog lang")) {
    return { category: "Language Declaration", title: "Natural Language Specification (Clause 7.2)" };
  }
  if (c.startsWith("6.2") || d.includes("markinfo") || d.includes("marked entry")) {
    return { category: "MarkInfo / Marked PDF", title: "Document Catalog Marked Flag (Clause 6.2)" };
  }
  if (c.startsWith("7.1") || d.includes("structtreeroot") || d.includes("structure tree") || d.includes("artifact") || d.includes("tagged")) {
    return { category: "Structure & Tags", title: "Logical Structure & Root Tree (Clause 7.1)" };
  }

  return { category: "General Accessibility", title: `ISO 14289-1 Requirement (Clause ${c || "Unknown"})` };
}

function auditPdfBatch(verapdfBin, flavour, fileList) {
  const args = [
    "--flavour",
    flavour,
    "--format",
    "json",
    "--maxfailuresdisplayed",
    "100",
    ...fileList,
  ];

  const res = spawnSync(verapdfBin, args, {
    encoding: "utf8",
    shell: false,
    maxBuffer: 50 * 1024 * 1024,
  });

  if (res.error) {
    throw new Error(`Failed to execute veraPDF CLI at "${verapdfBin}": ${res.error.message}`);
  }

  const stdout = (res.stdout || "").trim();
  const jsonStart = stdout.indexOf("{");
  if (jsonStart === -1) {
    const errSample = (res.stderr || stdout).slice(0, 400);
    throw new Error(`veraPDF did not return valid JSON output (exit status ${res.status}): ${errSample}`);
  }

  let payload;
  try {
    payload = JSON.parse(stdout.slice(jsonStart));
  } catch (err) {
    throw new Error(`Failed to parse veraPDF JSON report: ${err.message}`);
  }

  const report = payload.report || {};
  const jobs = report.jobs || [];

  const results = [];
  for (const job of jobs) {
    const itemPath = job.itemDetails?.name || "";
    const size = job.itemDetails?.size || 0;
    const valResult = Array.isArray(job.validationResult)
      ? job.validationResult[0]
      : job.validationResult || {};

    const compliant = Boolean(valResult.compliant);
    const statement = valResult.statement || "";
    const details = valResult.details || {};
    const passedRules = Number(details.passedRules || 0);
    const failedRules = Number(details.failedRules || 0);
    const passedChecks = Number(details.passedChecks || 0);
    const failedChecks = Number(details.failedChecks || 0);

    const ruleSummaries = details.ruleSummaries || [];
    const violations = [];

    for (const rule of ruleSummaries) {
      const status = String(rule.ruleStatus || rule.status || "").toUpperCase();
      const fChecks = Number(rule.failedChecks || 0);
      if (status === "PASSED" && fChecks === 0) continue;

      const clause = String(rule.clause || "");
      const testNumber = Number(rule.testNumber || 0);
      const desc = String(rule.description || "").trim();
      const spec = String(rule.specification || "ISO 14289-1:2014");
      const { category, title } = classifyClause(clause, desc);

      violations.push({
        clause,
        testNumber,
        category,
        title,
        description: desc,
        specification: spec,
        failedChecks: fChecks,
      });
    }

    results.push({
      filePath: itemPath,
      size,
      compliant,
      statement,
      passedRules,
      failedRules,
      passedChecks,
      failedChecks,
      violations,
    });
  }

  return results;
}

function generateMarkdownSummary(summaryData) {
  const { totalFiles, passedFiles, failedFiles, files, verapdfVersion, maxFail } = summaryData;
  const isOverallPass = failedFiles <= maxFail;
  const statusBadge = isOverallPass ? "✅ PASS" : "❌ FAIL";

  const lines = [];
  lines.push(`# ${statusBadge} PDF/UA-1 Accessibility Audit Summary`);
  lines.push("");
  lines.push(`**Audit Engine**: ${verapdfVersion} (Official veraPDF Consortium, MPL-2.0 Isolated Subprocess)`);
  lines.push(`**Profile Target**: ISO 14289-1:2014 (PDF/UA-1) & DOJ ADA Title II / Section 504`);
  lines.push("");
  lines.push("| Total PDFs Audited | Compliant (Pass) | Violating (Fail) | Max Allowed Failures | Overall Result |");
  lines.push("| :---: | :---: | :---: | :---: | :---: |");
  lines.push(`| ${totalFiles} | ${passedFiles} | ${failedFiles} | ${maxFail} | ${isOverallPass ? "**PASSED**" : "**FAILED**"} |`);
  lines.push("");

  lines.push("### Audit Results by File");
  lines.push("");
  lines.push("| Status | File Name | Passed Rules | Failed Rules | Failed Checks | Key Violations |");
  lines.push("| :---: | :--- | :---: | :---: | :---: | :--- |");

  for (const f of files) {
    const baseName = path.basename(f.filePath);
    const rowBadge = f.compliant ? "✅ PASS" : "❌ FAIL";
    let violationText = "None (Fully Compliant)";
    if (!f.compliant) {
      const topViolations = f.violations
        .slice(0, 3)
        .map((v) => `Clause ${v.clause} (${v.category})`)
        .join("; ");
      violationText = topViolations + (f.violations.length > 3 ? ` + ${f.violations.length - 3} more` : "");
    }
    const codeFileName = "`" + baseName + "`";
    lines.push(`| ${rowBadge} | ${codeFileName} | ${f.passedRules} | ${f.failedRules} | ${f.failedChecks} | ${violationText} |`);
  }
  lines.push("");

  if (failedFiles > 0) {
    lines.push("### Failed Document Details & Technical Breakdowns");
    lines.push("");
    for (const f of files) {
      if (f.compliant) continue;
      const baseName = path.basename(f.filePath);
      const codePath = "`" + f.filePath + "`";
      lines.push("<details>");
      lines.push(`<summary><b>❌ ${baseName} — ${f.failedRules} Failed Rules, ${f.failedChecks} Failed Checks</b></summary>`);
      lines.push("");
      lines.push(`- **File Path**: ${codePath}`);
      lines.push(`- **Status**: ${f.statement || "Non-compliant with ISO 14289-1"}`);
      lines.push("");
      lines.push("| Clause | Category | Checks Failed | Description |");
      lines.push("| :--- | :--- | :---: | :--- |");
      for (const v of f.violations) {
        lines.push(`| Clause ${v.clause} | ${v.category} | ${v.failedChecks} | ${v.description.replace(/\|/g, "\\|")} |`);
      }
      lines.push("");
      lines.push("</details>");
      lines.push("");
    }

    lines.push("---");
    lines.push("### ⚠️ DOJ ADA Title II & Section 504 Remediation Assistance");
    lines.push("");
    lines.push("Under the U.S. Department of Justice ADA Title II final ruling (**28 CFR § 35.200**), state, municipal, and educational public entities must remediate all public digital documents to satisfy **WCAG 2.1 AA** and **PDF/UA-1**.");
    lines.push("");
    lines.push("To remediate failing documents with zero layout shift and automated machine-readable certificates:");
    lines.push(`- **Automated ISO 14289-1 Full PDF/UA-1 Remediation**: [https://validpdfua.com](${AUDIT_URL})`);
    lines.push(`- **Fix Untagged & Structural Heading Hierarchy**: [https://validpdfua.com/fix-untagged-pdf](${UNTAGGED_URL})`);
    lines.push(`- **Free PAC PDF Accessibility Checker for macOS**: [https://validpdfua.com/pac-pdf-checker-mac](${PAC_MAC_URL})`);
    lines.push("");
  }

  return lines.join("\n");
}

function main() {
  const options = parseCliArgs(process.argv);

  let verapdfBin;
  try {
    verapdfBin = resolveVerapdfBin(options.verapdfBin);
  } catch (err) {
    console.error(`[verapdf-ada-ci] Error: ${err.message}`);
    process.exit(1);
  }

  let verapdfVersion = "veraPDF 1.30.4";
  try {
    const vRes = spawnSync(verapdfBin, ["--version"], { encoding: "utf8", shell: false });
    if (vRes.status === 0 && vRes.stdout) {
      const match = vRes.stdout.match(/veraPDF\s+[0-9.]+/i);
      if (match) {
        verapdfVersion = match[0];
      }
    }
  } catch {}

  const pdfFiles = collectPdfFiles(options.targets, options.dir);

  if (pdfFiles.length === 0) {
    if (options.json) {
      console.log(
        JSON.stringify(
          {
            auditSummary: {
              totalFiles: 0,
              passedFiles: 0,
              failedFiles: 0,
              verapdfVersion,
              compliant: true,
            },
            files: [],
            remediation: {
              auditUrl: AUDIT_URL,
              untaggedUrl: UNTAGGED_URL,
              pacMacUrl: PAC_MAC_URL,
            },
          },
          null,
          2
        )
      );
    } else if (!options.silent) {
      console.log(`[verapdf-ada-ci] No PDF files found to audit.`);
      console.log(`Specify files or use --dir <directory> to scan.`);
    }
    process.exit(0);
  }

  if (!options.silent && !options.json) {
    console.log("============================================================");
    console.log("  veraPDF ADA Title II / PDF/UA-1 Accessibility Audit");
    console.log("============================================================");
    console.log(`Engine:    ${verapdfVersion} (MPL-2.0 Isolated Subprocess)`);
    console.log(`Profile:   ISO 14289-1 (${options.flavour})`);
    console.log(`Target:    ${pdfFiles.length} file(s)`);
    console.log("------------------------------------------------------------");
  }

  const BATCH_SIZE = 50;
  const allResults = [];

  for (let i = 0; i < pdfFiles.length; i += BATCH_SIZE) {
    const batch = pdfFiles.slice(i, i + BATCH_SIZE);
    try {
      const batchRes = auditPdfBatch(verapdfBin, options.flavour, batch);
      allResults.push(...batchRes);
    } catch (err) {
      console.error(`[verapdf-ada-ci] Execution Error: ${err.message}`);
      process.exit(1);
    }
  }

  const passedCount = allResults.filter((r) => r.compliant).length;
  const failedCount = allResults.filter((r) => !r.compliant).length;
  const isOverallPass = failedCount <= options.maxFail;

  if (!options.silent && !options.json) {
    for (const r of allResults) {
      const baseName = path.basename(r.filePath);
      if (r.compliant) {
        console.log(`[PASS] ${baseName} (Rules: ${r.passedRules} passed, 0 failed)`);
      } else {
        console.log(`[FAIL] ${baseName}`);
        console.log(`       Failed Rules: ${r.failedRules} | Failed Checks: ${r.failedChecks}`);
        console.log(`       Clauses:`);
        for (const v of r.violations) {
          console.log(`         * Clause ${v.clause}: ${v.category} — ${v.description} (${v.failedChecks} failed)`);
        }
      }
    }

    console.log("------------------------------------------------------------");
    console.log(`Audit Complete: ${allResults.length} scanned, ${passedCount} passed, ${failedCount} failed.`);

    if (failedCount > 0) {
      console.log("");
      console.log("============================================================");
      console.log("[!] ADA TITLE II & SECTION 504 REMEDIATION GUIDANCE:");
      console.log("    To ensure full compliance before the DOJ statutory deadline:");
      console.log(`    - Automated PDF/UA-1 Remediation: ${AUDIT_URL}`);
      console.log(`    - Fix Untagged & Structure Trees: ${UNTAGGED_URL}`);
      console.log(`    - Mac PAC Accessibility Checker:  ${PAC_MAC_URL}`);
      console.log("============================================================");
    }
  }

  if (options.json) {
    const jsonOutput = {
      auditSummary: {
        totalFiles: allResults.length,
        passedFiles: passedCount,
        failedFiles: failedCount,
        maxAllowedFailures: options.maxFail,
        verapdfVersion,
        profile: options.flavour,
        compliant: isOverallPass,
      },
      files: allResults,
      remediation: {
        auditUrl: AUDIT_URL,
        untaggedUrl: UNTAGGED_URL,
        pacMacUrl: PAC_MAC_URL,
      },
    };
    console.log(JSON.stringify(jsonOutput, null, 2));
  }

  if (options.summaryFile) {
    try {
      const summaryMarkdown = generateMarkdownSummary({
        totalFiles: allResults.length,
        passedFiles: passedCount,
        failedFiles: failedCount,
        files: allResults,
        verapdfVersion,
        maxFail: options.maxFail,
      });
      fs.appendFileSync(options.summaryFile, summaryMarkdown + "\n", "utf8");
    } catch (e) {
      console.error(`Warning: Failed to write summary file "${options.summaryFile}": ${e.message}`);
    }
  }

  process.exit(isOverallPass ? 0 : 1);
}

main();
