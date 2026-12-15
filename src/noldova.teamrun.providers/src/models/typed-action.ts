/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { Resources as CoreResources } from "@noldova/teamrun.core";
import { Resources as ProtocolResources } from "@noldova/teamrun.protocol";

export class TypedAction {
  public readonly name: string;
  public readonly typed: string | null;
  public readonly texts: readonly string[];
  public readonly integers: readonly string[];
  public readonly places: readonly string[];
  public readonly required: readonly string[];

  public constructor(name: string, typed: string | null, texts: readonly string[], integers: readonly string[], places: readonly string[],
    required: readonly string[]) {
    this.name = name;
    this.typed = typed;
    this.texts = texts;
    this.integers = integers;
    this.places = places;
    this.required = required;
  }

  public isWhole(action: JsonObject): boolean {
    return this.isNamed(action) && this.required.every(t => Object.hasOwn(action, t))
      && Object.entries(action).every(([field, value]) => field === ProtocolResources.actionField
      || (field === this.typed || this.texts.includes(field)) && Object.isString(value)
      || this.integers.includes(field) && Number.isInteger(value) || this.places.includes(field) && TypedAction.isPlace(value));
  }

  public isTyping(action: JsonObject): boolean {
    return !Object.isNull(this.typed) && this.isNamed(action);
  }

  public hide(action: JsonObject): JsonObject {
    return Object.isNull(this.typed) || !this.isNamed(action) ? action : { ...action, [this.typed]: CoreResources.maskedSecret };
  }

  private isNamed(action: JsonObject): boolean {
    return action[ProtocolResources.actionField] === this.name;
  }

  private static isPlace(value: JsonValue): boolean {
    return Object.isString(value) || Array.isArray(value) && value.length === 2 && value.every(t => Number.isInteger(t));
  }
}
