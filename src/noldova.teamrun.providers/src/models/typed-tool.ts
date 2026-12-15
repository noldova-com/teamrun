/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject } from "@noldova/context.json";
import { Resources as CoreResources } from "@noldova/teamrun.core";
import { Resources as ProtocolResources, TypedSummary } from "@noldova/teamrun.protocol";

import type { ITypedTool } from "../interfaces/i-typed-tool.js";
import type { TypedToolWords } from "./typed-tool-words.js";

export class TypedTool implements ITypedTool {
  public readonly name: string;
  public readonly target: string;
  public readonly typed: string;
  public readonly texts: readonly string[];
  public readonly flags: readonly string[];
  public readonly words: TypedToolWords | null;

  public constructor(name: string, target: string, typed: string, texts: readonly string[], flags: readonly string[],
    words: TypedToolWords | null = null) {
    this.name = name;
    this.target = target;
    this.typed = typed;
    this.texts = texts;
    this.flags = flags;
    this.words = words;
  }

  public get copies(): readonly string[] {
    const summary = ProtocolResources.typedSummaryFields.get(this.name);
    return Object.isUndefined(summary) ? [this.typed] : [this.typed, summary];
  }

  public isWhole(input: JsonObject): boolean {
    return Object.isString(input[this.target]) && Object.isString(input[this.typed])
      && Object.entries(input).every(([field, value]) => field === this.target || field === this.typed
      || this.texts.includes(field) && Object.isString(value) || this.flags.includes(field) && Object.isBoolean(value));
  }

  public isFitting(input: JsonObject): boolean {
    return Object.hasOwn(input, this.target) && Object.hasOwn(input, this.typed);
  }

  public isTyping(): boolean {
    return true;
  }

  public mayCarry(input: JsonObject): boolean {
    return Object.keys(input).some(t => t !== this.target && !this.texts.includes(t) && !this.flags.includes(t));
  }

  public hide(input: JsonObject): JsonObject {
    return { ...TypedSummary.hideIn(this.name, input), [this.typed]: CoreResources.maskedSecret };
  }

  public textOf(input: JsonObject): string | null {
    const text = input[this.typed];
    return Object.isNull(this.words) && Object.isString(text) ? text : null;
  }
}
