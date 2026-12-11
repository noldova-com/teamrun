/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";

import { LocalResources } from "../services/local/local-resources.js";

export class LocalChatTool {
  public readonly name: string;
  public readonly description: string;
  public readonly parameters: JsonValue;

  public constructor(name: string, description: string, parameters: JsonValue) {
    this.name = name;
    this.description = description;
    this.parameters = parameters;
  }

  public toJson(): JsonObject {
    return {
      [LocalResources.typeField]: LocalResources.functionType,
      [LocalResources.functionField]: {
        [LocalResources.nameField]: this.name,
        [LocalResources.descriptionField]: this.description,
        [LocalResources.parametersField]: this.parameters
      }
    };
  }
}
