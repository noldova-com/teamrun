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
import { playwright } from "@vitest/browser-playwright";
import { parseSync } from "vite";
import { defineConfig } from "vitest/config";

import { AngularActivity } from "../scripts/angular/angular-activity.ts";
import { BrowserSessionDiagnostics } from "../scripts/angular/browser-session-diagnostics.ts";
import { ClassMetadataCoverage } from "../scripts/angular/class-metadata-coverage.ts";
import { FreeTestPorts } from "../scripts/angular/free-test-ports.ts";
import { KeptConnections } from "../scripts/angular/kept-connections.ts";
import { NodeDelays } from "../scripts/angular/node-delays.ts";
import { PreBundleCheck } from "../scripts/angular/pre-bundle-check.ts";
import { PreBundleRun } from "../scripts/angular/pre-bundle-run.ts";
import { RunningTests } from "../scripts/angular/running-tests.ts";
import { SpecTransformCheck } from "../scripts/angular/spec-transform-check.ts";
import { TestHangGuard } from "../scripts/angular/test-hang-guard.ts";
import { UncappedFrames } from "../scripts/angular/uncapped-frames.ts";

const compilerOptions: { paths: Record<string, string[]> } = JSON.parse(readFileSync(new URL("./tsconfig.spec.json", import.meta.url), "utf8")).compilerOptions;
const runningTests = new RunningTests(new NodeDelays());
const activity = new AngularActivity(new URL("../_build/angular-activity.jsonl", import.meta.url));

const testHost: string = "127.0.0.1";

export default defineConfig({
  plugins: [
    new PreBundleRun(fileURLToPath(new URL("..", import.meta.url)), process.env),
    new ClassMetadataCoverage(),
    new KeptConnections(),
    process.platform === "win32" || process.env["TEAMRUN_WINDOW_DOCS_SHOTS"] === "1" ? null : new UncappedFrames(playwright),
    new BrowserSessionDiagnostics(),
    activity,
    new TestHangGuard(),
    new PreBundleCheck((file, code) => parseSync(file, code, { sourceType: "module" }).errors,
      fileURLToPath(new URL("../_build/angular-pre-bundle.json", import.meta.url))),
    ...new SpecTransformCheck(fileURLToPath(new URL("../_build/angular-spec-transforms", import.meta.url))).plugins
  ],
  optimizeDeps: {
    include: ["@noldova/context.json"]
  },
  resolve: {
    alias: Object.fromEntries(Object.entries(compilerOptions.paths).map(([name, targets]) => [name, fileURLToPath(new URL(String(targets[0]), import.meta.url))]))
  },
  test: {
    api: { port: await new FreeTestPorts(testHost).pairAsync(), host: testHost },
    browser: {
      commands: {
        __vitest_screenshot: new ShortScreenshotNames().screenshot,
        noldovaTestStarted: (context, name, id, file) => {
          activity.machine.observe(context.page.context().browser());
          activity.start(id, file);
          runningTests.started(context, name);
        },
        noldovaPageSample: (_context, id, sample) => activity.sample(id, sample),
        noldovaTestEnded: (context, name, id, sample) => {
          activity.sample(id, sample, true);
          runningTests.ended(context, name);
        },
        teamrunDocsShots: () => process.env["TEAMRUN_WINDOW_DOCS_SHOTS"] === "1"
          ? fileURLToPath(new URL("./noldova.teamrun.docs/public/screenshots", import.meta.url)) : null,
        teamrunPointerAway: ({ page }) => page.mouse.move(-1, -1),
        teamrunWindowSize: ({ page }, width: number, height: number) => page.setViewportSize({ width, height })
      }
    },
    coverage: {
      reportsDirectory: fileURLToPath(new URL("../_build/angular-coverage", import.meta.url))
    },
    retry: process.env["NOLDOVA_TEST_RETRY"] === "1" ? 1 : 0
  }
});
