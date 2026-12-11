/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ShortScreenshotNames } from "@noldova/ui.components.angular/testing/node";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

import { FreeTestPorts } from "../../../../../scripts/angular/free-test-ports.ts";

const testHost: string = "127.0.0.1";

export default defineConfig({
  test: {
    include: ["long-title.fixture.ts"],
    attachmentsDir: process.env["NOLDOVA_FAILURE_SCREENSHOT_ATTACHMENTS"],
    api: { port: await new FreeTestPorts(testHost).pairAsync(), host: testHost },
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: "chromium" }],
      commands: { __vitest_screenshot: new ShortScreenshotNames().screenshot }
    }
  }
});
