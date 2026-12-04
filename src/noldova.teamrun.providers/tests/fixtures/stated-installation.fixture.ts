/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type IProviderKindInstallation, ProviderKindVersions } from "@noldova/teamrun.core";

export class StatedInstallation implements IProviderKindInstallation {
  public readonly unavailable: string | null;
  public readonly missingTool: string | null;
  public readonly isInstalled: boolean;
  public readonly foundPath?: string | null;
  public readonly notInstalledReason?: string | null;

  public constructor(unavailable: string | null, missingTool: string | null, isInstalled: boolean, foundPath?: string | null,
    notInstalledReason?: string | null) {
    this.unavailable = unavailable;
    this.missingTool = missingTool;
    this.isInstalled = isInstalled;
    if (!Object.isUndefined(foundPath))
      this.foundPath = foundPath;
    if (!Object.isUndefined(notInstalledReason))
      this.notInstalledReason = notInstalledReason;
  }

  public readVersions(): Promise<ProviderKindVersions> {
    return Promise.resolve(ProviderKindVersions.unknown);
  }

  public install(): Promise<string> {
    return Promise.resolve("");
  }
}
