/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ClaudePolicyReader } from "./claude-policy.reader.js";

await new ClaudePolicyReader().runAsync(import.meta.main);
