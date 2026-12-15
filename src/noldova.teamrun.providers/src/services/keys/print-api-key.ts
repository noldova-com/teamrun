/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ApiKeyPrinter } from "./api-key-printer.js";

await new ApiKeyPrinter().runAsync(import.meta.main, process.argv.slice(2));
