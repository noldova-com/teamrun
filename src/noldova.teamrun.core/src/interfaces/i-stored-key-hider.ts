/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";

import type { StoredKeyFinding } from "../models/stored-key-finding.js";

export interface IStoredKeyHider {
  hideStep(step: JsonObject, providerKind: string | null): StoredKeyFinding;
  hideRequest(request: JsonObject): StoredKeyFinding;
}
