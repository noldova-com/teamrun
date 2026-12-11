/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { execFileSync } from "node:child_process";
import path from "node:path";

import "@noldova/context.core";

import { ProfileException } from "./profile.exception.ts";

export class AppDataFolder {
  private static readonly WINDOWS: string = "win32";
  private static readonly ELEVATED_SUFFIX: string = "-elevated";
  private static readonly HIGH_INTEGRITY: string = "S-1-16-12288";
  private static readonly SYSTEM_ROOT: string = "SystemRoot";
  private static readonly WHOAMI: readonly string[] = ["System32", "whoami.exe"];

  public static of(data: string, platform: NodeJS.Platform, readGroups: () => string): string {
    return platform === AppDataFolder.WINDOWS && readGroups().includes(AppDataFolder.HIGH_INTEGRITY) ? `${data}${AppDataFolder.ELEVATED_SUFFIX}` : data;
  }

  public static readGroups(environment: NodeJS.ProcessEnv = process.env): string {
    const root = environment[AppDataFolder.SYSTEM_ROOT];
    if (Object.isUndefined(root))
      throw new ProfileException("SystemRoot isn't set, so Windows' whoami can't be found to read whether this process runs as administrator.");
    return execFileSync(path.join(root, ...AppDataFolder.WHOAMI), ["/groups"], { encoding: "utf8" });
  }
}
