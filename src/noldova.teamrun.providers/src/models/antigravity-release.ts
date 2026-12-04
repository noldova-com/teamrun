/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import "@noldova/context.core";
import { ProviderKindVersions } from "@noldova/teamrun.core";

import { Resources } from "../resources.js";

export class AntigravityRelease {
  public readonly version: string;
  public readonly url: string;
  public readonly sha256: string;
  public readonly executableName: string;
  public readonly harnessName: string;

  public constructor(version: string, url: string, sha256: string, executableName: string, harnessName: string) {
    this.version = version;
    this.url = url;
    this.sha256 = sha256;
    this.executableName = executableName;
    this.harnessName = harnessName;
  }

  public static executableNameOf(platform: string): string {
    return platform === Resources.windowsPlatform ? Resources.antigravityWindowsExecutableName : Resources.antigravityExecutableName;
  }

  public static harnessNameOf(platform: string): string {
    return platform === Resources.windowsPlatform ? Resources.antigravityWindowsHarnessName : Resources.antigravityHarnessName;
  }

  public static accepts(version: string | null): boolean {
    if (Object.isNull(version) || !Resources.antigravityVersionPattern.test(version))
      return false;
    return version === Resources.antigravityMinimumVersion || new ProviderKindVersions(Resources.antigravityMinimumVersion, version).update === version;
  }

  public static isGoogleAddress(url: string): boolean {
    let address: URL;
    try {
      address = new URL(url);
    }
    catch {
      return false;
    }
    return `${address.origin}/` === Resources.antigravityDownloadOrigin && address.username === String.empty && address.password === String.empty
      && address.search === String.empty && address.hash === String.empty && address.pathname.startsWith(Resources.antigravityDownloadPath)
      && address.pathname.endsWith(Resources.acpArchiveZipExtension);
  }

  public static installedVersion(directory: string, platform: string): string | null {
    let names: readonly string[];
    try {
      names = readdirSync(directory);
    }
    catch {
      return null;
    }
    const complete = names.filter(t => AntigravityRelease.accepts(t) && existsSync(join(directory, t, AntigravityRelease.executableNameOf(platform)))
      && existsSync(join(directory, t, AntigravityRelease.harnessNameOf(platform))));
    return complete.reduce<string | null>((newest, t) => Object.isNull(newest) || new ProviderKindVersions(newest, t).update === t ? t : newest, null);
  }
}
