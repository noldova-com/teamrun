/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";

import type { TypedToolWords } from "../models/typed-tool-words.js";

export interface ITypedTool {
  readonly name: string;
  readonly copies: readonly string[];
  readonly words: TypedToolWords | null;

  isWhole(input: JsonObject): boolean;
  isFitting(input: JsonObject): boolean;
  isTyping(input: JsonObject): boolean;
  mayCarry(input: JsonObject): boolean;
  hide(input: JsonObject): JsonObject;
  textOf(input: JsonObject): string | null;
}
