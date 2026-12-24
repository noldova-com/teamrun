/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

import "@noldova/context.core";

import type { ProcessRunner } from "../processes/process-runner.ts";
import { MacSignature } from "./mac-signature.ts";
import { UpdateCheckException } from "./update-check.exception.ts";

export class UnpackedApp {
  private static readonly BUNDLE: string = "TeamRun.app";
  private static readonly VERSION: RegExp = /<key>CFBundleShortVersionString<\/key>\s*<string>([^<]+)<\/string>/;
  private static readonly TIMEOUT: number = 300_000;

  public readonly bundle: string;
  public readonly version: string;
  public readonly signature: MacSignature;

  private constructor(bundle: string, version: string, signature: MacSignature) {
    this.bundle = bundle;
    this.version = version;
    this.signature = signature;
  }

  public static async unpackAsync(runner: ProcessRunner, file: string, folder: string): Promise<UnpackedApp> {
    await UnpackedApp.requireAsync(runner, "pkgutil", ["--expand-full", file, folder], path.dirname(folder), `${file} couldn't be unpacked`);
    const found = (await readdir(folder, { recursive: true })).filter(t => path.basename(t) === UnpackedApp.BUNDLE);
    const [inside] = found;
    if (Object.isUndefined(inside) || found.length !== 1)
      throw new UpdateCheckException(`${file} holds ${found.length} apps named ${UnpackedApp.BUNDLE} instead of one.`);
    const bundle = path.join(folder, inside);
    await UnpackedApp.requireAsync(runner, "codesign", ["--verify", "--deep", "--strict", bundle], folder, `The signature of the app in ${file} isn't valid`);
    await UnpackedApp.requireAsync(runner, "spctl", ["--assess", "--type", "execute", bundle], folder, `macOS doesn't accept the app in ${file}, so it isn't signed and notarized`);
    const signature = MacSignature.parse(await UnpackedApp.requireAsync(runner, "codesign", ["--display", "--verbose=2", bundle], folder, `The signature of the app in ${file} couldn't be read`));
    if (Object.isNull(signature))
      throw new UpdateCheckException(`The app in ${file} isn't signed by a team.`);
    const version = UnpackedApp.VERSION.exec(await readFile(path.join(bundle, "Contents", "Info.plist"), "utf8"))?.[1];
    if (Object.isUndefined(version))
      throw new UpdateCheckException(`The app in ${file} names no version.`);
    return new UnpackedApp(bundle, version, signature);
  }

  private static async requireAsync(runner: ProcessRunner, command: string, args: readonly string[], folder: string, failure: string): Promise<string> {
    const result = await runner.captureAsync(command, args, folder, UnpackedApp.TIMEOUT);
    if (!result.isSuccessful)
      throw new UpdateCheckException(`${failure}: ${result.text}`);
    return result.text;
  }
}
