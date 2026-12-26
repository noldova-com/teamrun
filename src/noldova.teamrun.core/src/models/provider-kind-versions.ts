/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SemanticVersion } from "@noldova/context.text";

import { DatedVersion } from "./dated-version.js";

export class ProviderKindVersions {
  public static readonly unknown: ProviderKindVersions = new ProviderKindVersions(null, null);

  public readonly installed: string | null;
  public readonly latest: string | null;
  public readonly notice: string | null;
  public readonly isWithdrawn: boolean;

  public constructor(installed: string | null, latest: string | null, notice: string | null = null, isWithdrawn: boolean = false) {
    this.installed = installed;
    this.latest = latest;
    this.notice = notice;
    this.isWithdrawn = isWithdrawn;
  }

  public get update(): string | null {
    if (this.isWithdrawn)
      return null;
    if (Object.isNull(this.installed) || Object.isNull(this.latest))
      return this.latest;
    return ProviderKindVersions.isNewer(this.latest, this.installed) ? this.latest : null;
  }

  private static isNewer(latest: string, installed: string): boolean {
    const latestDated = DatedVersion.tryParse(latest);
    const installedDated = DatedVersion.tryParse(installed);
    if (!Object.isNull(latestDated) && !Object.isNull(installedDated))
      return latestDated.compareTo(installedDated) > 0;
    const latestVersion = SemanticVersion.tryParseShortened(latest);
    const installedVersion = SemanticVersion.tryParseShortened(installed);
    return !Object.isNull(latestVersion) && !Object.isNull(installedVersion) && latestVersion.compareTo(installedVersion) > 0;
  }
}
