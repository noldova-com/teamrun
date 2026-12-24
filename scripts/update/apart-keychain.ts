/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdir } from "node:fs/promises";
import path from "node:path";

import type { ProcessRunner } from "../processes/process-runner.ts";
import { UpdateCheckException } from "./update-check.exception.ts";

export class ApartKeychain {
  private static readonly COMMAND: string = "security";
  private static readonly PASSWORD: string = "made-up";
  private static readonly ENTRY: string = "TeamRun Safe Storage";
  private static readonly TRIED: string = "TeamRun update check";
  private static readonly TIMEOUT: number = 30_000;

  private readonly runner: ProcessRunner;
  private readonly file: string;
  private readonly before: string;
  private readonly machine: NodeJS.ProcessEnv;

  public readonly environment: NodeJS.ProcessEnv;

  private constructor(runner: ProcessRunner, file: string, before: string, machine: NodeJS.ProcessEnv, environment: NodeJS.ProcessEnv) {
    this.runner = runner;
    this.file = file;
    this.before = before;
    this.machine = machine;
    this.environment = environment;
  }

  public static async createAsync(runner: ProcessRunner, home: string, environment: NodeJS.ProcessEnv): Promise<ApartKeychain> {
    const folder = path.join(home, "Library", "Keychains");
    await mkdir(folder, { recursive: true });
    await mkdir(path.join(home, "Library", "Preferences"), { recursive: true });
    const file = path.join(folder, "login.keychain-db");
    const moved: NodeJS.ProcessEnv = { ...environment, HOME: home, CFFIXED_USER_HOME: home };
    const keychain = new ApartKeychain(runner, file, await ApartKeychain.describeAsync(runner, home, environment), environment, moved);
    if (await ApartKeychain.readDefaultAsync(runner, home, moved) === await ApartKeychain.readDefaultAsync(runner, home, environment))
      throw new UpdateCheckException("macOS doesn't take the check's own home folder, so nothing was changed or started.");
    for (const args of [
      ["create-keychain", "-p", ApartKeychain.PASSWORD, file],
      ["set-keychain-settings", file],
      ["list-keychains", "-d", "user", "-s", file],
      ["default-keychain", "-d", "user", "-s", file],
      ["add-generic-password", "-s", ApartKeychain.TRIED, "-a", ApartKeychain.TRIED, "-w", ApartKeychain.PASSWORD, file]
    ])
      await ApartKeychain.requireAsync(runner, args, home, moved);
    if (!(await ApartKeychain.requireAsync(runner, ["default-keychain"], home, moved)).includes(file))
      throw new UpdateCheckException("The app wouldn't use the check's own Keychain, so nothing was started.");
    if (!(await ApartKeychain.requireAsync(runner, ["find-generic-password", "-s", ApartKeychain.TRIED, "-w", file], home, moved)).includes(ApartKeychain.PASSWORD))
      throw new UpdateCheckException("The check's own Keychain doesn't give back what was saved in it, so nothing was started.");
    await keychain.requireOwnUntouchedAsync();
    return keychain;
  }

  public async requireEntryAsync(): Promise<void> {
    if (!(await this.runner.captureAsync(ApartKeychain.COMMAND, ["find-generic-password", "-s", ApartKeychain.ENTRY, this.file], path.dirname(this.file), ApartKeychain.TIMEOUT, this.environment)).isSuccessful)
      throw new UpdateCheckException(`The app made no entry "${ApartKeychain.ENTRY}" in the check's own Keychain, so the check would prove nothing.`);
  }

  public async requireOwnUntouchedAsync(): Promise<void> {
    if (await ApartKeychain.describeAsync(this.runner, path.dirname(this.file), this.machine) !== this.before)
      throw new UpdateCheckException("This Mac's own Keychain settings or its TeamRun entry changed during the check.");
  }

  private static async describeAsync(runner: ProcessRunner, folder: string, environment: NodeJS.ProcessEnv): Promise<string> {
    const texts = [await ApartKeychain.requireAsync(runner, ["default-keychain"], folder, environment), await ApartKeychain.requireAsync(runner, ["list-keychains"], folder, environment)];
    const entry = await runner.captureAsync(ApartKeychain.COMMAND, ["find-generic-password", "-s", ApartKeychain.ENTRY], folder, ApartKeychain.TIMEOUT, environment);
    return [...texts, entry.output].join("\n");
  }

  private static async readDefaultAsync(runner: ProcessRunner, folder: string, environment: NodeJS.ProcessEnv): Promise<string> {
    return (await runner.captureAsync(ApartKeychain.COMMAND, ["default-keychain"], folder, ApartKeychain.TIMEOUT, environment)).text;
  }

  private static async requireAsync(runner: ProcessRunner, args: readonly string[], folder: string, environment: NodeJS.ProcessEnv): Promise<string> {
    const result = await runner.captureAsync(ApartKeychain.COMMAND, args, folder, ApartKeychain.TIMEOUT, environment);
    if (!result.isSuccessful)
      throw new UpdateCheckException(`"security ${args[0]}" failed: ${result.text}`);
    return result.text;
  }
}
