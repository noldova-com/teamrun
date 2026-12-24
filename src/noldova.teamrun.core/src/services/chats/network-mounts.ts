/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFile } from "node:fs/promises";

import "@noldova/context.core";

import { Resources } from "../../resources.js";
import { DriveTargets } from "../projects/drive-targets.js";

export class NetworkMounts {
  private readonly platform: string;
  private readonly readTableAsync: () => Promise<string>;
  private reading: Promise<readonly string[] | null> | null = null;

  public constructor(platform: string = process.platform, readTableAsync: () => Promise<string> = () => NetworkMounts.tableOfAsync(platform)) {
    this.platform = platform;
    this.readTableAsync = readTableAsync;
  }

  public static async tableOfAsync(platform: string): Promise<string> {
    if (platform === Resources.linuxPlatform)
      return await readFile(Resources.linuxMountsPath, Resources.utf8Encoding);
    return await DriveTargets.runAsync(Resources.mountsFileName, [], { encoding: Resources.utf8Encoding, timeout: Resources.driveListLimit });
  }

  public readAsync(): Promise<readonly string[] | null> {
    this.reading ??= this.readTableAsync().then(t => this.foldersOf(t), () => null);
    return this.reading;
  }

  private foldersOf(table: string): readonly string[] {
    if (this.platform === Resources.linuxPlatform)
      return [...table.matchAll(Resources.linuxMountPattern)].filter(([, , type = String.empty]) => Resources.networkMountTypePattern.test(type))
        .map(([, folder = String.empty]) => folder.replace(Resources.mountEscapePattern, (_, code: string) => String.fromCharCode(Number.parseInt(code, 8))));
    return [...table.matchAll(Resources.mountPattern)]
      .filter(([, , options = String.empty]) => !options.split(Resources.mountOptionSeparator).includes(Resources.localMountOption))
      .map(([, folder = String.empty]) => folder);
  }
}
