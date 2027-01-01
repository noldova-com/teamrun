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
import { ProfileFolderPath } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources.js";
import { ConfigurationText } from "../configuration-text.js";
import { PersonInstructions } from "../person-instructions.js";
import { UsualFolder } from "../usual-folder.js";

export class GrokInheritedMode {
  public static async readAsync(environment: NodeJS.ProcessEnv, workingDirectory: string | null): Promise<string | null> {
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

  private static async looseningAsync(files: readonly string[]): Promise<string | null> {
    for (const file of files) {
      const mode = await GrokInheritedMode.modeInAsync(file);
      if (!Object.isNull(mode))
        return Resources.grokLooseningModes.includes(mode) ? file : null;
    }
    return null;
  }

  private static async modeInAsync(file: string): Promise<string | null> {
    try {
      const text = await ConfigurationText.readAsync(file, t => t, t => t);
      return Object.isNull(text) ? null : GrokInheritedMode.modeOf(JsonReader.parse(text));
    }
    catch {
      return null;
    }
  }

  private static modeOf(settings: JsonReader): string | null {
    const permissions = settings.hasField(Resources.claudePermissionsField) ? settings.readNullableObject(Resources.claudePermissionsField) : null;
    const named = permissions?.hasField(Resources.claudeDefaultModeField) === true ? permissions : settings;
    return named.readOptionalString(Resources.claudeDefaultModeField) ?? null;
  }
}
