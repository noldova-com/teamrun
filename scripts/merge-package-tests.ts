/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PackageTestMerge } from "./checks/package-test-merge.ts";
import { ProcessRunner } from "./processes/process-runner.ts";

const [folder = "", parts = ""] = process.argv.slice(2);
if (folder === "" || !/^[2-8]$/u.test(parts)) {
  process.stdout.write("Usage: npm run test:merge -- <folder that holds each part's folder> <parts>\n");
  process.exitCode = 2;
}
else
  process.exitCode = await new PackageTestMerge(process.cwd(), new ProcessRunner(), process.stdout, process.env).runAsync(folder, Number(parts)) ? 0 : 1;
