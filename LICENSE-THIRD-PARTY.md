# Third-Party License & Architectural Isolation Notice

## 1. Primary Package License
The `verapdf-ada-ci` runner and CLI codebase is licensed under the permissive **MIT License**.

## 2. External Engine Isolation (veraPDF 1.30.4)
This package invokes the external binary `verapdf` as an isolated operating system child process via `child_process.spawnSync` / `execFileSync` with explicit argument arrays and `shell: false`.

- **Dual Licensing Election**: veraPDF is dual-licensed under GPL-3.0+ and the **Mozilla Public License 2.0 (MPL-2.0)** by the veraPDF Consortium.
- **License Election**: Under terms of the veraPDF distribution, this integration elects the **MPL-2.0** terms.
- **Zero Linking / Zero Compiling**: `verapdf-ada-ci` does not statically or dynamically link, embed, or bundle any veraPDF JARs, Java classes, or GPL/AGPL source code.
- **Zero Proprietary Font Bundling**: This repository contains zero proprietary Microsoft or Apple fonts (e.g. Arial, Times New Roman).

## 3. Compliance Summary
| Component | License | Relationship | In-Process Linking |
| :--- | :--- | :--- | :--- |
| `verapdf-ada-ci` (CLI & Action) | MIT | Native Codebase | N/A |
| `veraPDF 1.30.4` | MPL-2.0 (Elected) | External Subprocess CLI | None (Loose IPC) |
