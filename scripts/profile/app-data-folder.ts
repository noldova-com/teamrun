/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { execFileSync } from "node:child_process";

export class AppDataFolder {
  private static readonly WINDOWS: string = "win32";
  private static readonly ELEVATED_SUFFIX: string = "-elevated";
  private static readonly HIGH_INTEGRITY: string = "S-1-16-12288";

  public static of(data: string, platform: NodeJS.Platform, readGroups: () => string): string {
    return platform === AppDataFolder.WINDOWS && readGroups().includes(AppDataFolder.HIGH_INTEGRITY) ? `${data}${AppDataFolder.ELEVATED_SUFFIX}` : data;
  }

  public static readGroups(): string {
    return execFileSync("whoami", ["/groups"], { encoding: "utf8" });
  }
}
