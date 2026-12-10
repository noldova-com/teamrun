/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

import { LoadedPartCoverage } from "../scripts/angular/loaded-part-coverage.ts";

export default defineConfig({
  test: {
    reporters: ["default", "json", new LoadedPartCoverage()],
    coverage: {
      enabled: true,
      provider: "v8",
      reportsDirectory: fileURLToPath(new URL("../_build/angular-coverage", import.meta.url))
    }
  }
});
