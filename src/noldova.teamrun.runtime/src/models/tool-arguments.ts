/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ToolFailure, ToolFailureCode, ToolFailureException } from "@noldova/desktop.runtime";
import type { JsonReader } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class ToolArguments {
  public static readNonBlank(input: JsonReader, name: string): string {
    try {
      return input.readNonBlankString(name);
    }
    catch {
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, Resources.formatBlankArgument(name)));
    }
  }
}
