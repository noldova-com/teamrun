/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";

export class SendResultText {
  public static cut(tool: string | null, text: string, length: number): string {
    if (text.length <= length || Object.isNull(tool) || !Resources.sendTools.includes(tool))
      return text.slice(0, length);
    try {
      return JSON.stringify(JSON.parse(text, (field, value: JsonValue) => field === ProtocolResources.detailsField ? [] : value));
    }
    catch {
      return text.slice(0, length);
    }
  }
}
