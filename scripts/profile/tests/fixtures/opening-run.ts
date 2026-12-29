/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { OpeningFolder } from "../../opening-folder.ts";

const [root = ""] = process.argv.slice(2);
const folder = await OpeningFolder.createAsync(root, () => [], 0, () => undefined);
mkdirSync(path.join(folder.path, "released"));
writeFileSync(path.join(folder.path, "released", "chats.db"), "Made-up chats.");
process.stdout.write(`${folder.path}\n`);
process.stdin.resume();
