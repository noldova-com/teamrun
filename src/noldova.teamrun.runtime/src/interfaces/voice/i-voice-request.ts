/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonReader } from "@noldova/context.json";

export interface IVoiceRequest {
  readonly id: string;
  take(message: JsonReader): void;
  close(): void;
  fail(reason: string): void;
}
