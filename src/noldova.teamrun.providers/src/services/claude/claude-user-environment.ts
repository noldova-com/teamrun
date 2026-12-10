/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { join } from "node:path";
import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { ConfigurationUnreadableException } from "../../exceptions/configuration-unreadable.exception.js";
import { Resources } from "../../resources.js";
import { ConfigurationText } from "../configuration-text.js";

export class ClaudeUserEnvironment {
  public static async readAsync(profileFolder: string): Promise<Readonly<Record<string, string>>> {
    const file = join(profileFolder, Resources.claudeSettingsFile);
    const text = await ConfigurationText.readAsync(file, t => Resources.formatClaudeSettingsUnreadable(t), t => Resources.formatClaudeSettingsTooLarge(t));
    if (Object.isNull(text))
      return {};
    let environment: Record<string, unknown>;
    try {
      const reader = JsonReader.parse(text);
      environment = reader.hasField(Resources.claudeEnvironmentField) ? reader.readObject(Resources.claudeEnvironmentField).toJson() : {};
    }
    catch (error) {
      throw new ConfigurationUnreadableException(Resources.formatClaudeSettingsUnreadable(file), error);
    }
    const values: Record<string, string> = {};
    for (const [name, value] of Object.entries(environment)) {
      if (typeof value === "string")
        values[name] = value;
    }
    return values;
  }
}
