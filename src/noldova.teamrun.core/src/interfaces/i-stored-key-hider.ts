/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";

export interface IStoredKeyHider {
  hideStep(step: JsonObject): JsonObject | null;
  hideRequest(request: JsonObject): JsonObject | null;
}
