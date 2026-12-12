/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from "node:path";

import { defineConfig } from "playwright/test";

import { DocsShot } from "./fixtures/docs-shot.ts";
import base from "./playwright.config.ts";

process.env[DocsShot.FOLDER_VARIABLE] = path.resolve(import.meta.dirname, "..", "..", "..", "noldova.teamrun.docs", "public", "screenshots");

export default defineConfig({
  ...base,
  testDir: path.join(import.meta.dirname, "docs-shots"),
  testIgnore: []
});
