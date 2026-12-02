#!/usr/bin/env node
/**
 * scripts/set-repo-owner.mjs
 * Zero-dependency script to synchronize GitHub repository owner across:
 * - package.json
 * - README.md
 * - .github/workflows/*.yml
 *
 * Usage:
 *   node scripts/set-repo-owner.mjs <owner>
 * Example:
 *   node scripts/set-repo-owner.mjs validpdfua
 *   node scripts/set-repo-owner.mjs example-org
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const pkgRoot = path.resolve(__dirname, "..");

const newOwner = (process.argv[2] || "validpdfua").trim();
if (!newOwner || !/^[a-zA-Z0-9_-]+$/.test(newOwner)) {
  console.error("[set-repo-owner] Error: invalid owner name:", newOwner);
  process.exit(1);
}

console.log(`[set-repo-owner] Setting repository owner to: ${newOwner}`);

// 1. Update package.json
const pkgJsonPath = path.join(pkgRoot, "package.json");
if (fs.existsSync(pkgJsonPath)) {
  const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, "utf8"));
  pkg.repository = {
    type: "git",
    url: `https://github.com/${newOwner}/verapdf-ada-ci.git`,
  };
  pkg.bugs = {
    url: `https://github.com/${newOwner}/verapdf-ada-ci/issues`,
  };
  pkg.homepage = `https://github.com/${newOwner}/verapdf-ada-ci#readme`;
  fs.writeFileSync(pkgJsonPath, JSON.stringify(pkg, null, 2) + "\n", "utf8");
  console.log("  -> Updated package.json");
}

// 2. Update README.md
const readmePath = path.join(pkgRoot, "README.md");
if (fs.existsSync(readmePath)) {
  let readme = fs.readFileSync(readmePath, "utf8");
  readme = readme.replace(
    /uses:\s+([a-zA-Z0-9_-]+)\/verapdf-ada-ci@/g,
    `uses: ${newOwner}/verapdf-ada-ci@`
  );
  fs.writeFileSync(readmePath, readme, "utf8");
  console.log("  -> Updated README.md");
}

// 3. Update workflows in .github/workflows/*.yml
const workflowsDir = path.join(pkgRoot, ".github", "workflows");
if (fs.existsSync(workflowsDir)) {
  const files = fs.readdirSync(workflowsDir);
  for (const f of files) {
    if (f.endsWith(".yml") || f.endsWith(".yaml")) {
      const p = path.join(workflowsDir, f);
      let content = fs.readFileSync(p, "utf8");
      const updated = content.replace(
        /uses:\s+([a-zA-Z0-9_-]+)\/verapdf-ada-ci@/g,
        `uses: ${newOwner}/verapdf-ada-ci@`
      );
      if (updated !== content) {
        fs.writeFileSync(p, updated, "utf8");
        console.log(`  -> Updated ${f}`);
      }
    }
  }
}

console.log("[set-repo-owner] Done.");
