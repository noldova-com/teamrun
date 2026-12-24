/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";

import type { PreparedContent } from "../models/prepared-content.js";

export interface IStoredContentSource {
  read(messageId: string, hash: string): PreparedContent | null;
  readStep(messageId: string, place: number): JsonValue | null;
}
