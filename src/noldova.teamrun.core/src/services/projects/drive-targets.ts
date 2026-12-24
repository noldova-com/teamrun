/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { execFile, type ExecFileOptionsWithStringEncoding } from "node:child_process";
import { win32 } from "node:path";
import { promisify } from "node:util";

import "@noldova/context.core";

import { Resources } from "../../resources.js";

export class DriveTargets {
  private readonly executeAsync: (file: string, args: readonly string[], options: ExecFileOptionsWithStringEncoding) => Promise<string>;
  private readonly systemFolder: string;
  private readonly limit: number;

  public constructor(executeAsync: (file: string, args: readonly string[], options: ExecFileOptionsWithStringEncoding) => Promise<string> = DriveTargets.runAsync,
    systemRoot: string = DriveTargets.systemRootOf(process.env), limit: number = Resources.driveQuestionLimit) {
    this.executeAsync = executeAsync;
    this.systemFolder = win32.join(systemRoot, Resources.windowsSystemFolderName);
    this.limit = limit;
  }

  public static async runAsync(file: string, args: readonly string[], options: ExecFileOptionsWithStringEncoding): Promise<string> {
    return (await promisify(execFile)(file, args, options)).stdout;
  }

  public static systemRootOf(environment: NodeJS.ProcessEnv): string {
    return environment[Resources.systemRootVariable] ?? Resources.windowsSystemRoot;
  }

  public async findAsync(letter: string): Promise<string | null> {
    const ending = AbortSignal.timeout(this.limit);
    const target = await this.findSubstitutedAsync(letter, ending) ?? await this.findMappedAsync(letter, ending);
    if (!Object.isNull(target) && Resources.unprintedPathPattern.test(target))
      throw new Error(Resources.formatDriveTargetUnreadable(letter));
    return target;
  }

  private async findSubstitutedAsync(letter: string, ending: AbortSignal): Promise<string | null> {
    const printed = await this.askAsync(Resources.substitutedDrivesFileName, [], ending);
    const drive = [...printed.matchAll(Resources.substitutedDrivePattern)].find(t => t[1] === letter);
    return drive?.[2]?.replace(Resources.substitutedSharePrefixPattern, Resources.sharePrefix) ?? null;
  }

  private async findMappedAsync(letter: string, ending: AbortSignal): Promise<string | null> {
    try {
      const printed = await this.askAsync(Resources.mappedDrivesFileName, [Resources.mappedDriveArgument, `${letter}:`], ending);
      return Resources.mappedDrivePattern.exec(printed)?.[1] ?? null;
    }
    catch (error) {
      if (error instanceof Error && "code" in error && error.code === Resources.driveNotMappedExitCode)
        return null;
      throw error;
    }
  }

  private askAsync(file: string, args: readonly string[], signal: AbortSignal): Promise<string> {
    return this.executeAsync(win32.join(this.systemFolder, file), args, { cwd: this.systemFolder, encoding: Resources.utf8Encoding, signal, windowsHide: true });
  }
}
