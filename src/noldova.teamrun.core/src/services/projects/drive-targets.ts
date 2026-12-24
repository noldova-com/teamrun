/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { execFile } from "node:child_process";
import { win32 } from "node:path";
import { promisify } from "node:util";

import "@noldova/context.core";

import { Resources } from "../../resources.js";

export class DriveTargets {
  private readonly executeAsync: (file: string, args: readonly string[], options: { cwd: string; windowsHide: boolean; windowsVerbatimArguments: boolean }) =>
    Promise<{ stdout: string }>;
  private readonly systemFolder: string;

  public constructor(executeAsync: (file: string, args: readonly string[], options: { cwd: string; windowsHide: boolean; windowsVerbatimArguments: boolean }) =>
    Promise<{ stdout: string }> = promisify(execFile), systemRoot: string = process.env[Resources.systemRootVariable] ?? Resources.windowsSystemRoot) {
    this.executeAsync = executeAsync;
    this.systemFolder = win32.join(systemRoot, Resources.windowsSystemFolderName);
  }

  public async findAsync(letter: string): Promise<string | null> {
    const answer = await this.askAsync(letter);
    const target = Resources.substitutedDrivePattern.exec(answer)?.[1]?.replace(Resources.substitutedSharePrefixPattern, Resources.sharePrefix)
      ?? Resources.mappedDrivePattern.exec(answer)?.[1] ?? null;
    if (!Object.isNull(target) && Resources.unprintedPathPattern.test(target))
      throw new Error(Resources.formatDriveTargetUnreadable(letter));
    return target;
  }

  private async askAsync(letter: string): Promise<string> {
    try {
      return (await this.executeAsync(win32.join(this.systemFolder, Resources.windowsShellFileName),
        [...Resources.windowsShellCommandArguments, Resources.formatDriveQuestion(letter)],
        { cwd: this.systemFolder, windowsHide: true, windowsVerbatimArguments: true })).stdout;
    }
    catch (error) {
      if (error instanceof Error && "code" in error && error.code === Resources.driveNotMappedExitCode)
        return String.empty;
      throw error;
    }
  }
}
