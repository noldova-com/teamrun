/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type IProviderKindInstallation, ProviderKindVersions } from "@noldova/teamrun.core";

import { InstallFailedException } from "../../exceptions/install-failed.exception.js";
import type { LocatedExecutable } from "../../models/located-executable.js";
import { Resources } from "../../resources.js";

export class FoundProgramInstallation implements IProviderKindInstallation {
  public readonly unavailable: string | null = null;
  public readonly missingTool: string | null = null;
  private readonly locate: () => LocatedExecutable | null;
  private readonly displayName: string;

  public constructor(locate: () => LocatedExecutable | null, displayName: string) {
    this.locate = locate;
    this.displayName = displayName;
  }

  public get isInstalled(): boolean {
    return !Object.isNull(this.locate());
  }

  public get foundPath(): string | null {
    return this.locate()?.path ?? null;
  }

  public readVersions(): Promise<ProviderKindVersions> {
    return Promise.resolve(ProviderKindVersions.unknown);
  }

  public install(): Promise<string> {
    return Promise.reject(new InstallFailedException(Resources.formatInstallLeftToPerson(this.displayName)));
  }
}
