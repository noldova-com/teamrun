/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { TypedSummary } from "@noldova/teamrun.protocol";

import type { ITypedTool } from "../interfaces/i-typed-tool.js";
import type { TypedAction } from "./typed-action.js";
import type { TypedToolWords } from "./typed-tool-words.js";

export class TypedBatchTool implements ITypedTool {
  public readonly name: string;
  public readonly list: string;
  public readonly summary: string;
  public readonly actions: readonly TypedAction[];
  public readonly words: TypedToolWords;

  public constructor(name: string, list: string, summary: string, actions: readonly TypedAction[], words: TypedToolWords) {
    this.name = name;
    this.list = list;
    this.summary = summary;
    this.actions = actions;
    this.words = words;
  }

  public get copies(): readonly string[] {
    return [this.list, this.summary, ...this.actions.flatMap(t => Object.isNull(t.typed) ? [] : [t.typed])];
  }

  public isWhole(input: JsonObject): boolean {
    const items = input[this.list];
    return Array.isArray(items) && items.every(t => TypedBatchTool.isJsonObject(t) && this.actions.some(action => action.isWhole(t)))
      && Object.isString(input[this.summary]) && Object.keys(input).every(t => t === this.list || t === this.summary);
  }

  public isFitting(input: JsonObject): boolean {
    return Object.hasOwn(input, this.list) && Object.hasOwn(input, this.summary) && this.mayCarry(input);
  }

  public isTyping(input: JsonObject): boolean {
    return this.itemsOf(input).some(t => this.actions.some(action => action.isTyping(t)));
  }

  public mayCarry(input: JsonObject): boolean {
    return Object.keys(input).some(t => t !== this.list && t !== this.summary)
      || Object.hasOwn(input, this.list) && (this.isTyping(input) || !this.isWhole(input));
  }

  public hide(input: JsonObject): JsonObject {
    return { ...TypedSummary.hideIn(this.name, input), [this.list]: this.itemsOf(input).map(t => this.actions.reduce((item, action) => action.hide(item), t)) };
  }

  public textOf(): string | null {
    return null;
  }

  private itemsOf(input: JsonObject): readonly JsonObject[] {
    const items = input[this.list];
    return Array.isArray(items) ? items.filter(t => TypedBatchTool.isJsonObject(t)) : [];
  }

  private static isJsonObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
