/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { Resources as ProtocolResources } from "@noldova/teamrun.protocol";

export class HiddenText {
  public static isOnlyHidden(before: JsonValue, after: JsonValue): boolean {
    if (Object.isString(before))
      return Object.isString(after) && HiddenText.isHiddenString(before, after);
    if (Array.isArray(before))
      return Array.isArray(after) && before.length === after.length
        && before.every((t, index) => HiddenText.isOnlyHiddenIn(t, after[index]));
    if (!HiddenText.isJsonObject(before))
      return before === after;
    if (!HiddenText.isJsonObject(after))
      return false;
    const names = Object.keys(before);
    return names.join("\n") === Object.keys(after).join("\n") && names.every(t => HiddenText.isOnlyHiddenIn(before[t], after[t]));
  }

  private static isOnlyHiddenIn(before: JsonValue | undefined, after: JsonValue | undefined): boolean {
    return !Object.isUndefined(before) && !Object.isUndefined(after) && HiddenText.isOnlyHidden(before, after);
  }

  private static isHiddenString(before: string, after: string): boolean {
    if (before === after)
      return true;
    const start = after.indexOf(ProtocolResources.maskedText);
    if (start < 0 || !before.startsWith(after.slice(0, start)))
      return false;
    const end = after.lastIndexOf(ProtocolResources.maskedText) + ProtocolResources.maskedText.length;
    let position = start;
    for (const part of after.slice(start, end).split(ProtocolResources.maskedText)) {
      const found = before.indexOf(part, position);
      if (found < 0)
        return false;
      position = found + part.length;
    }
    return before.length - after.length + end >= position && before.endsWith(after.slice(end));
  }

  private static isJsonObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
