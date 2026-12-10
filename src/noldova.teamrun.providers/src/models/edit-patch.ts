/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type JsonObject, JsonException, JsonReader } from "@noldova/context.json";
import { Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";

export class EditPatch {
  public readonly text: string;

  public constructor(text: string) {
    this.text = text;
  }

  public static fieldsOf(result: unknown): JsonObject {
    if (!Object.isObject(result) || !(Resources.structuredPatchField in result))
      return {};
    try {
      const lines = JsonReader.fromValue(result, Resources.claudeToolResultPath).readObjectArray(Resources.structuredPatchField).flatMap(t => [
        Resources.formatPatchHunkHeader(t.readInteger(Resources.oldStartField), t.readInteger(Resources.oldLinesField), t.readInteger(Resources.newStartField),
          t.readInteger(Resources.newLinesField)),
        ...t.readStringArray(Resources.patchLinesField)
      ]);
      return lines.length === 0 ? {} : new EditPatch(lines.join(Resources.lineSeparator)).toJson();
    }
    catch (error) {
      if (error instanceof JsonException)
        return {};
      throw error;
    }
  }

  public toJson(): JsonObject {
    return { [ProtocolResources.patchField]: this.text };
  }
}
