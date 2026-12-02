import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const pkgDir = path.resolve(__dirname, "..");
const binPath = path.join(pkgDir, "bin", "verapdf-ada-ci.mjs");
const fixturesDir = path.join(pkgDir, "test", "fixtures");

const compliantPdf = path.join(fixturesDir, "compliant-sample.pdf");
const noncompliantPdf = path.join(fixturesDir, "noncompliant-sample.pdf");

before(() => {
  fs.mkdirSync(fixturesDir, { recursive: true });

  if (!fs.existsSync(compliantPdf) || !fs.existsSync(noncompliantPdf)) {
    const pyScript = [
      "import sys",
      "sys.path.insert(0, \"02-sites/validpdfua.com/services/remediator\")",
      "from tests.generate_fixtures import _make_already_compliant_pdfua1, _make_municipal_dual_column_notice",
      "from pathlib import Path",
      "fx_dir = Path(\"" + fixturesDir + "\")",
      "fonts_dir = Path(\"02-sites/validpdfua.com/services/remediator/fonts\")",
      "comp_pdf = fx_dir / \"compliant-sample.pdf\"",
      "noncomp_pdf = fx_dir / \"noncompliant-sample.pdf\"",
      "_make_already_compliant_pdfua1(comp_pdf, fonts_dir, fx_dir)",
      "_make_municipal_dual_column_notice(noncomp_pdf)"
    ].join("\n");
    const res = spawnSync("/Users/yifan/.cache/gemini-seo/validpdfua-venv/bin/python", ["-c", pyScript], {
      encoding: "utf8",
      shell: false,
    });
    if (res.status !== 0) {
      throw new Error("Failed to generate test fixtures: " + (res.stderr || res.stdout));
    }
  }

  assert.ok(fs.existsSync(compliantPdf), "compliant-sample.pdf must exist");
  assert.ok(fs.existsSync(noncompliantPdf), "noncompliant-sample.pdf must exist");
});

describe("verapdf-ada-ci CLI & Action Test Suite", () => {
  it("passes PDF/UA-1 compliant sample with exit code 0 and reports 0 failed rules", () => {
    const res = spawnSync(process.execPath, [binPath, compliantPdf], {
      encoding: "utf8",
      shell: false,
    });

    assert.equal(res.status, 0, "Compliant PDF must yield exit code 0");
    assert.match(res.stdout, /\[PASS\]/);
    assert.match(res.stdout, /compliant-sample\.pdf/);
    assert.match(res.stdout, /0 failed/);
    assert.match(res.stdout, /1 scanned, 1 passed, 0 failed/);
  });

  it("fails untagged/violating sample with exit code 1 and outputs structured remediation guidance", () => {
    const tmpSummary = path.join(os.tmpdir(), "summary-test-" + Date.now() + ".md");
    try {
      const res = spawnSync(process.execPath, [binPath, "--summary-file", tmpSummary, noncompliantPdf], {
        encoding: "utf8",
        shell: false,
      });

      assert.equal(res.status, 1, "Non-compliant PDF must yield exit code 1");
      assert.match(res.stdout, /\[FAIL\]/);
      assert.match(res.stdout, /noncompliant-sample\.pdf/);
      assert.match(res.stdout, /Failed Rules: 7/);
      assert.match(res.stdout, /Clause 7\.1/);
      assert.match(res.stdout, /Clause 6\.2/);
      assert.match(res.stdout, /Clause 7\.21/);

      // Verify exact referral URL parameters
      assert.match(res.stdout, /https:\/\/validpdfua\.com\/\?ref=verapdf-ada-ci/);
      assert.match(res.stdout, /https:\/\/validpdfua\.com\/fix-untagged-pdf\?ref=verapdf-ada-ci/);
      assert.match(res.stdout, /https:\/\/validpdfua\.com\/pac-pdf-checker-mac\?ref=verapdf-ada-ci/);

      // Verify GitHub Action Step Summary file creation and content
      assert.ok(fs.existsSync(tmpSummary), "Summary file must be created");
      const summaryContent = fs.readFileSync(tmpSummary, "utf8");
      assert.match(summaryContent, /# ❌ FAIL PDF\/UA-1 Accessibility Audit Summary/);
      assert.match(summaryContent, /DOJ ADA Title II & Section 504 Remediation Assistance/);
      assert.match(summaryContent, /https:\/\/validpdfua\.com\/\?ref=verapdf-ada-ci/);
      assert.match(summaryContent, /<details>/);
    } finally {
      if (fs.existsSync(tmpSummary)) {
        fs.unlinkSync(tmpSummary);
      }
    }
  });

  it("handles malicious filenames with special characters and shell tokens safely with zero injection", () => {
    // Malicious name containing subshell evaluation $(touch pwn) and backtick evaluation `id`
    const maliciousName = path.join(fixturesDir, "bad file $(touch pwn);`id`.pdf");
    const pwnWorkspace = path.join(process.cwd(), "pwn");
    const pwnFixtures = path.join(fixturesDir, "pwn");

    if (fs.existsSync(pwnWorkspace)) fs.unlinkSync(pwnWorkspace);
    if (fs.existsSync(pwnFixtures)) fs.unlinkSync(pwnFixtures);

    try {
      fs.copyFileSync(noncompliantPdf, maliciousName);
      assert.ok(fs.existsSync(maliciousName), "Maliciously named file must exist for test");

      const res = spawnSync(process.execPath, [binPath, maliciousName], {
        encoding: "utf8",
        shell: false,
      });

      assert.equal(res.status, 1);
      assert.equal(fs.existsSync(pwnWorkspace), false, "touch pwn must NOT execute in cwd");
      assert.equal(fs.existsSync(pwnFixtures), false, "touch pwn must NOT execute in fixtures");
    } finally {
      if (fs.existsSync(maliciousName)) fs.unlinkSync(maliciousName);
      if (fs.existsSync(pwnWorkspace)) fs.unlinkSync(pwnWorkspace);
      if (fs.existsSync(pwnFixtures)) fs.unlinkSync(pwnFixtures);
    }
  });

  it("supports machine-readable --json output format", () => {
    const res = spawnSync(process.execPath, [binPath, "--json", compliantPdf], {
      encoding: "utf8",
      shell: false,
    });

    assert.equal(res.status, 0);
    const parsed = JSON.parse(res.stdout);
    assert.equal(parsed.auditSummary.totalFiles, 1);
    assert.equal(parsed.auditSummary.passedFiles, 1);
    assert.equal(parsed.auditSummary.failedFiles, 0);
    assert.equal(parsed.auditSummary.compliant, true);
    assert.equal(parsed.remediation.auditUrl, "https://validpdfua.com/?ref=verapdf-ada-ci");
    assert.equal(parsed.files[0].compliant, true);
    assert.equal(parsed.files[0].passedRules, 106);
  });

  it("respects --max-fail tolerance threshold", () => {
    const res = spawnSync(process.execPath, [binPath, "--max-fail", "1", noncompliantPdf], {
      encoding: "utf8",
      shell: false,
    });

    assert.equal(res.status, 0, "Should succeed when failure count <= maxFail");
    assert.match(res.stdout, /\[FAIL\] noncompliant-sample\.pdf/);
    assert.match(res.stdout, /Audit Complete: 1 scanned, 0 passed, 1 failed/);
  });

  it("handles directory scanning recursively via --dir", () => {
    const res = spawnSync(process.execPath, [binPath, "--dir", fixturesDir, "--max-fail", "10"], {
      encoding: "utf8",
      shell: false,
    });

    assert.equal(res.status, 0);
    assert.match(res.stdout, /compliant-sample\.pdf/);
    assert.match(res.stdout, /noncompliant-sample\.pdf/);
    assert.match(res.stdout, /Audit Complete: 2 scanned, 1 passed, 1 failed/);
  });
});
