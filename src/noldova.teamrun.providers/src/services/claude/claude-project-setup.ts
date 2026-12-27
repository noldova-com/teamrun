/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync } from "node:fs";
import { join } from "node:path";

import "@noldova/context.core";
import { ProfileFolderPath } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources.js";
import { PersonInstructions } from "../person-instructions.js";

export class ClaudeProjectSetup {
  public static isIn(workingDirectory: string, configFolder: string, homeDirectory: string): boolean {
    if (ProfileFolderPath.isSame(PersonInstructions.repositoryRoot(workingDirectory), homeDirectory))
      return false;
    return PersonInstructions.foldersOf(workingDirectory).some(folder => Resources.claudeProjectFiles.some(t => existsSync(join(folder, t)))
      || !ProfileFolderPath.isSame(join(folder, Resources.claudeHomeFolderName), configFolder)
        && Resources.claudeProjectFolderEntries.some(t => existsSync(join(folder, Resources.claudeHomeFolderName, t))));
  }

  public static trustCommandOf(workingDirectory: string, ownFolder: string | null, platform: string): string {
    return platform === Resources.windowsPlatform ? Resources.formatWindowsClaudeTrustCommand(workingDirectory, ownFolder)
      : Resources.formatPosixClaudeTrustCommand(workingDirectory, ownFolder);
  }
}
