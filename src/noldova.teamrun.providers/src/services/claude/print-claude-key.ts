/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ClaudeKeyHelper } from "./claude-key-helper.js";

await new ClaudeKeyHelper().runAsync(import.meta.main, process.argv.slice(2));
