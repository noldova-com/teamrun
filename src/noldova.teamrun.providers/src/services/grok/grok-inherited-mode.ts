/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { stat } from "node:fs/promises";
import { join } from "node:path";

import "@noldova/context.core";
import { JsonException, type JsonObject, JsonReader, type JsonValue } from "@noldova/context.json";
import { ProfileFolderPath } from "@noldova/teamrun.protocol";

import { InheritedMode } from "../../models/inherited-mode.js";
import { Resources } from "../../resources.js";
import { ConfigurationText } from "../configuration-text.js";
import { PersonInstructions } from "../person-instructions.js";
import { UsualFolder } from "../usual-folder.js";

export class GrokInheritedMode {
  public static async readAsync(environment: NodeJS.ProcessEnv, workingDirectory: string | null): Promise<InheritedMode | null> {
    const home = UsualFolder.home(environment);
    const own = GrokInheritedMode.filesIn(home);
    const project = Object.isNull(workingDirectory) ? [] : GrokInheritedMode.foldersOf(workingDirectory, home).flatMap(t => GrokInheritedMode.filesIn(t));
    return await GrokInheritedMode.looseningAsync([...project, ...own]) ?? await GrokInheritedMode.looseningAsync(own);
  }

  private static filesIn(folder: string): readonly string[] {
    return Resources.claudeFolderSettingsFiles.map(t => join(folder, Resources.claudeHomeFolderName, t)).reverse();
  }

  private static foldersOf(workingDirectory: string, home: string): readonly string[] {
    return ProfileFolderPath.isSame(PersonInstructions.repositoryRoot(workingDirectory), home) ? [workingDirectory]
      : [...PersonInstructions.foldersOf(workingDirectory)].reverse();
  }

  private static async looseningAsync(files: readonly string[]): Promise<InheritedMode | null> {
    for (const file of files) {
      const found = await GrokInheritedMode.modeInAsync(file);
      if (!Object.isNull(found))
        return Object.isNull(found.mode) || Resources.grokLooseningModes.includes(found.mode) ? found : null;
    }
    return null;
  }

  private static async modeInAsync(file: string): Promise<InheritedMode | null> {
    const stats = await stat(file).catch(() => null);
    if (!Object.isNull(stats) && (!stats.isFile() || stats.size > Resources.maximumConfigurationBytes))
      return stats.isFile() ? new InheritedMode(file, null) : null;
    try {
      const text = await ConfigurationText.readAsync(file, String, String);
      const mode = Object.isNull(text) ? null : GrokInheritedMode.modeOf(JsonReader.parseValue(text));
      return Object.isNull(mode) ? null : new InheritedMode(file, mode);
    }
    catch (error) {
      return error instanceof JsonException && !(error.cause instanceof SyntaxError) ? new InheritedMode(file, null) : null;
    }
  }

  private static modeOf(settings: JsonValue): string | null {
    const nested = GrokInheritedMode.fieldOf(GrokInheritedMode.fieldOf(settings, Resources.claudePermissionsField), Resources.claudeDefaultModeField);
    const mode = Object.isUndefined(nested) ? GrokInheritedMode.fieldOf(settings, Resources.claudeDefaultModeField) : nested;
    return Object.isString(mode) ? mode : null;
  }

  private static fieldOf(value: JsonValue | undefined, name: string): JsonValue | undefined {
    return GrokInheritedMode.isJsonObject(value) ? value[name] : undefined;
  }

  private static isJsonObject(value: JsonValue | undefined): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
