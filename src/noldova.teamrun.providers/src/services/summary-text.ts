/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonReader, JsonValue } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class SummaryText {
  public static cut(text: string, length: number = Resources.maximumSummaryLength): string {
    return text.length > length ? `${text.slice(0, length - 1)}${Resources.ellipsis}` : text;
  }

  public static ofValues(input: JsonReader, isSecret: boolean = false): string {
    const keys = Object.keys(input.toJson());
    const shown = keys.slice(0, Resources.maximumInputKeys)
      .map(t => isSecret ? t : Resources.formatInputValue(t, SummaryText.cut(SummaryText.textOf(input.readValue(t)), Resources.maximumInputValueLength)));
    return [...shown, ...keys.length > Resources.maximumInputKeys ? [Resources.ellipsis] : []].join(Resources.listSeparator);
  }

  public static isSecretTool(tool: string): boolean {
    return Resources.secretInputTools.some(t => t === tool || Resources.formatTeamRunToolName(t) === tool);
  }

  private static textOf(value: JsonValue): string {
    return Object.isString(value) ? value : JSON.stringify(value);
  }
}
