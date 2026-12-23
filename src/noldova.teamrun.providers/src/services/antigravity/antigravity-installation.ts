/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type IProviderKindInstallation, ProviderKindVersions } from "@noldova/teamrun.core";

import { AntigravityRelease } from "../../models/antigravity-release.js";
import { Resources } from "../../resources.js";
import type { AntigravityServerChoice } from "./antigravity-server-choice.js";

export class AntigravityInstallation implements IProviderKindInstallation {
  private readonly installer: IProviderKindInstallation;
  private readonly choice: AntigravityServerChoice;
  private readonly readVersion: () => Promise<string | null>;

  public constructor(installer: IProviderKindInstallation, choice: AntigravityServerChoice, readVersion: () => Promise<string | null>) {
    this.installer = installer;
    this.choice = choice;
    this.readVersion = readVersion;
  }

  public get unavailable(): string | null {
    return this.installer.unavailable;
  }

  public get missingTool(): string | null {
    return this.installer.missingTool;
  }

  public get isInstalled(): boolean {
    return this.installer.isInstalled || !Object.isNull(this.foundPath);
  }

  public get foundPath(): string | null {
    const found = this.choice.current();
    return Object.isNull(found) || !AntigravityRelease.accepts(found.version) ? null : found.path;
  }

  public get notInstalledReason(): string | null {
    if (this.installer.isInstalled)
      return null;
    const found = this.choice.current();
    return Object.isNull(found) || AntigravityRelease.accepts(found.version) ? null : Resources.formatAntigravityPathUnsupported(found.path, found.version);
  }

  public async readVersions(checksLatest: boolean): Promise<ProviderKindVersions> {
    const found = await this.choice.readAsync(this.readVersion);
    if (!Object.isNull(found) && AntigravityRelease.accepts(found.version))
      return new ProviderKindVersions(found.version, null);
    return this.installer.readVersions(checksLatest);
  }

  public install(progress: (received: number, total: number) => void, signal: AbortSignal, commit: () => void,
    chosen: (version: string, isWithdrawn?: boolean) => void): Promise<string> {
    return this.installer.install(progress, signal, commit, chosen);
  }
}
