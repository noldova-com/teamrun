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

import { DriveList } from "../../models/drive-list.js";
import { KnownDrive } from "../../models/known-drive.js";
import { Resources } from "../../resources.js";

export class DriveTargets {
  private readonly executeAsync: (file: string, args: readonly string[], options: ExecFileOptionsWithStringEncoding) => Promise<string>;
  private readonly systemFolder: string;
  private readonly limit: number;
  private readonly stopped: AbortSignal | null;

  public constructor(executeAsync: (file: string, args: readonly string[], options: ExecFileOptionsWithStringEncoding) => Promise<string> = DriveTargets.runAsync,
    systemRoot: string = DriveTargets.systemRootOf(process.env), limit: number = Resources.driveQuestionLimit,
    stopped: AbortSignal | null = null) {
    this.executeAsync = executeAsync;
    this.systemFolder = win32.join(systemRoot, Resources.windowsSystemFolderName);
    this.limit = limit;
    this.stopped = stopped;
  }

  public static async runAsync(file: string, args: readonly string[], options: ExecFileOptionsWithStringEncoding): Promise<string> {
    return (await promisify(execFile)(file, args, options)).stdout;
  }

  public static systemRootOf(environment: NodeJS.ProcessEnv): string {
    return environment[Resources.systemRootVariable] ?? Resources.windowsSystemRoot;
  }

  public async findAsync(letter: string): Promise<string | null> {
    const ending = this.endingOf();
    const target = (await this.findSubstitutedAsync(ending)).get(letter) ?? await this.findMappedAsync(letter, ending);
    if (!Object.isNull(target) && Resources.unprintedPathPattern.test(target))
      throw new Error(Resources.formatDriveTargetUnreadable(letter));
    return target;
  }

  public async listAsync(): Promise<DriveList> {
    const ending = this.endingOf();
    const [local, mapped, substituted] = await Promise.all([
      this.findLettersAsync(Resources.volumesFileName, [], Resources.volumeDrivePattern, ending).catch(() => null),
      this.findAllMappedAsync(ending).catch(() => null),
      this.findSubstitutedAsync(ending).catch(() => null)
    ]);
    const targets = new Map([...mapped ?? [], ...substituted ?? []]);
    const drives = new Map((local ?? []).map(t => [t, new KnownDrive(null)]));
    const unclear = new Set<string>();
    for (const [letter, target] of targets) {
      drives.delete(letter);
      if (Object.isNull(target) || Resources.unprintedPathPattern.test(target))
        unclear.add(letter);
      else
        drives.set(letter, new KnownDrive(target));
    }
    return new DriveList(drives, unclear, ![local, mapped, substituted].some(t => Object.isNull(t)));
  }

  public async isLocalAsync(letter: string): Promise<boolean | null> {
    const kind = (await this.askAsync(Resources.driveKindFileName, [...Resources.driveKindArguments, Resources.formatDriveKindQuestion(letter)],
      this.endingOf())).trim();
    if (kind === Resources.networkDriveKind)
      return false;
    return Resources.localDriveKindPattern.test(kind) ? true : null;
  }

  private endingOf(): AbortSignal {
    const limit = AbortSignal.timeout(this.limit);
    return Object.isNull(this.stopped) ? limit : AbortSignal.any([limit, this.stopped]);
  }

  private async findSubstitutedAsync(ending: AbortSignal): Promise<ReadonlyMap<string, string>> {
    const printed = await this.askAsync(Resources.substitutedDrivesFileName, [], ending);
    return new Map([...printed.matchAll(Resources.substitutedDrivePattern)]
      .map(([, letter = String.empty, target = String.empty]) => [letter, target.replace(Resources.substitutedSharePrefixPattern, Resources.sharePrefix)]));
  }

  private async findAllMappedAsync(ending: AbortSignal): Promise<ReadonlyMap<string, string | null>> {
    const letters = await this.findLettersAsync(Resources.mappedDrivesFileName, [Resources.mappedDriveArgument], Resources.mappedLetterPattern, ending);
    return new Map(await Promise.all(letters.map(async t => [t, await this.findMappedAsync(t, ending).catch(() => null)] as const)));
  }

  private async findLettersAsync(file: string, args: readonly string[], pattern: RegExp, ending: AbortSignal): Promise<readonly string[]> {
    return [...(await this.askAsync(file, args, ending)).matchAll(pattern)].map(([, letter = String.empty]) => letter);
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

  private async askAsync(file: string, args: readonly string[], signal: AbortSignal): Promise<string> {
    signal.throwIfAborted();
    return this.executeAsync(win32.join(this.systemFolder, file), args, { cwd: this.systemFolder, encoding: Resources.utf8Encoding, signal, windowsHide: true });
  }
}
