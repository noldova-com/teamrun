/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ClaudeKeyPrinter } from "./claude-key-printer.js";

await new ClaudeKeyPrinter().runAsync(import.meta.main, process.argv.slice(2));
