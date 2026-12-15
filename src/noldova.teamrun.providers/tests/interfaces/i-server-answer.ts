/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";

import type { IServerAnswerError } from "./i-server-answer-error.js";

export interface IServerAnswer {
  readonly result: JsonValue;
  readonly error: IServerAnswerError | null;
}
