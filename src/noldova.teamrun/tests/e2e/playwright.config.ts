/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from "node:path";

import { defineConfig } from "playwright/test";

const output = path.resolve(import.meta.dirname, "..", "..", "..", "..", "_build", "e2e");
const part = process.env["TEAMRUN_E2E_SPECS"];

export default defineConfig({
  testDir: import.meta.dirname,
  testMatch: part === undefined ? "*.spec.ts" : part.split(",").map(t => `**/e2e/${t}`),
  testIgnore: process.env["GITHUB_EVENT_NAME"] === "pull_request" ? "docs-shots/**" : [],
  timeout: 300_000,
  globalTimeout: 2_100_000,
  workers: 1,
  retries: 0,
  forbidOnly: true,
  outputDir: path.join(output, "results"),
  reporter: [["list"], ["json", { outputFile: path.join(output, "report.json") }], [path.join(import.meta.dirname, "fixtures", "leftovers-reporter.ts")],
    [path.join(import.meta.dirname, "fixtures", "machine-reporter.ts")]]
});
