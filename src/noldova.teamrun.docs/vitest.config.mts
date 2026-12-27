/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { ShortScreenshotNames } from "@noldova/ui.components.angular/testing/node";
import type { Alias } from "vite";
import { defineConfig } from "vitest/config";

import { ClassMetadataCoverage } from "../../scripts/angular/class-metadata-coverage.ts";
import { FreeTestPorts } from "../../scripts/angular/free-test-ports.ts";
import { KeptConnections } from "../../scripts/angular/kept-connections.ts";
import { TestHangGuard } from "../../scripts/angular/test-hang-guard.ts";

const paths: Record<string, string[]> = JSON.parse(readFileSync(new URL("./tsconfig.json", import.meta.url), "utf8")).compilerOptions.paths;
const wildcard = "*";
const special = /[.*+?^${}()|[\]\\]/gu;

const aliasOf = (name: string, target: string): Alias => name.endsWith(wildcard)
  ? { find: new RegExp(`^${name.slice(0, -wildcard.length).replace(special, "\\$&")}(.*)$`, "u"), replacement: `${fileURLToPath(new URL(target.slice(0, -wildcard.length), import.meta.url))}$1` }
  : { find: name, replacement: fileURLToPath(new URL(target, import.meta.url)) };

const testHost: string = "127.0.0.1";

export default defineConfig({
  plugins: [
    new ClassMetadataCoverage(),
    new KeptConnections(),
    new TestHangGuard()
  ],
  resolve: {
    alias: Object.entries(paths).map(([name, targets]) => aliasOf(name, String(targets[0])))
  },
  test: {
    api: { port: await new FreeTestPorts(testHost).pairAsync(), host: testHost },
    expect: { poll: { timeout: 15_000 } },
    hookTimeout: 30_000,
    testTimeout: 30_000,
    browser: { commands: { __vitest_screenshot: new ShortScreenshotNames().screenshot } },
    coverage: {
      reportsDirectory: fileURLToPath(new URL("../../_build/docs-coverage", import.meta.url))
    }
  }
});
