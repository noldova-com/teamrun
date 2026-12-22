/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync } from "node:fs";

import { app, crashReporter } from "electron";

const folder = process.env["TEAMRUN_CRASH_FOLDER"];

if (process.type === "browser" && folder !== undefined) {
  mkdirSync(folder, { recursive: true });
  app.setPath("crashDumps", folder);
  crashReporter.start({ uploadToServer: false, compress: false });
}
