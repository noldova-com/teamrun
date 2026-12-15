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
import { SummaryText } from "../services/summary-text.js";

export class RequestSummary {
  public readonly text: string;
  public readonly isWhole: boolean;

  public constructor(text: string, isWhole: boolean) {
    this.text = SummaryText.cut(text);
    this.isWhole = isWhole && this.text === text;
  }

  public static ofTarget(tool: string, target: string, input: JsonValue): RequestSummary {
    return new RequestSummary(Resources.formatToolWithCommand(tool, target), RequestSummary.holdsAll(input, target));
  }

  public static ofInputs(name: string, input: JsonReader, isSecret: boolean): RequestSummary {
    const values = SummaryText.ofValues(input, isSecret);
    if (values.length === 0)
      return new RequestSummary(name, true);
    const entries = Object.entries(input.toJson());
    const isWhole = !isSecret && entries.length <= Resources.maximumInputKeys
      && entries.every(([key, value]) => !key.includes(Resources.listSeparator) && RequestSummary.isListedWhole(SummaryText.textOf(value)));
    return new RequestSummary(Resources.formatToolWithKeys(name, values), isWhole);
  }

  public static holdsAll(input: JsonValue, target: string | null): boolean {
    if (!Object.isObject(input) || Array.isArray(input))
      return false;
    const values = Object.values(input);
    return Object.isNull(target) ? values.length === 0 : values.length === 1 && values[0] === target;
  }

  private static isListedWhole(value: string): boolean {
    return value.length <= Resources.maximumInputValueLength && !value.includes(Resources.listSeparator);
  }
}
