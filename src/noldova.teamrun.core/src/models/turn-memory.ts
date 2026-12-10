/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";

import { Resources } from "../resources.js";

export class TurnMemory {
  public readonly ownFolder: string;
  public readonly followsTeammate: boolean;
  public readonly profileFolders: readonly string[];

  public constructor(ownFolder: string, followsTeammate: boolean, profileFolders: readonly string[]) {
    ArgumentException.throwIfNullOrWhitespace(ownFolder, Resources.ownFolderParameterName);
    for (const folder of profileFolders)
      ArgumentException.throwIfNullOrWhitespace(folder, Resources.profileFoldersParameterName);

    this.ownFolder = ownFolder;
    this.followsTeammate = followsTeammate;
    this.profileFolders = [...profileFolders];
  }
}
