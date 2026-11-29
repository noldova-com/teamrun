/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from "node:path";

import { DocsSymbols } from "./docs/docs-symbols.ts";

// npm run symbols refreshes the docs site's subset of the symbol font; npm run symbols:check checks it.
await DocsSymbols.create(path.resolve(import.meta.dirname, "../../..")).runAsync(process.argv.slice(2));
