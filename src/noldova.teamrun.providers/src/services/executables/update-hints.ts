/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { realpathSync } from "node:fs";
import "@noldova/context.core";
import type { IProviderKindInstallation } from "@noldova/teamrun.core";

import { Resources } from "../../resources.js";
import { NpmGlobalPackage } from "../installs/npm-global-package.js";

export class UpdateHints {
  public static of(path: string, platform: string, npmPackage: string | null, npmCommand: string | null, otherwise: string | null): string | null {
    if (!Object.isNull(npmPackage) && !Object.isNull(NpmGlobalPackage.find(path, npmPackage, platform)))
      return Object.isNull(npmCommand) ? null : Resources.formatUpdateWith(npmCommand);
    const real = UpdateHints.realPathOf(path);
    if (Resources.homebrewFolderPattern.test(real))
      return Resources.formatUpdateWith(Resources.homebrewUpgradeCommand);
    if (platform === Resources.windowsPlatform && (Resources.wingetFolderPattern.test(path) || Resources.wingetFolderPattern.test(real)))
      return Resources.formatUpdateWith(Resources.wingetUpgradeCommand);
    return otherwise;
  }

  public static unlessOwn(installation: IProviderKindInstallation, own: string | null, found: (path: string) => string | null): (path: string) => string | null {
    return path => Object.isNullOrUndefined(installation.foundPath) ? own : found(path);
  }

  private static realPathOf(path: string): string {
    try {
      return realpathSync(path);
    }
    catch {
      return path;
    }
  }
}
