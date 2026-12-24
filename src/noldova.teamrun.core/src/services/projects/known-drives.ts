/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { win32 } from "node:path";

import "@noldova/context.core";

import { KnownDrive } from "../../models/known-drive.js";
import { Resources } from "../../resources.js";
import { DriveTargets } from "./drive-targets.js";

export class KnownDrives {
  public static readonly shared: KnownDrives = new KnownDrives();

  private readonly listAsync: () => Promise<ReadonlyMap<string, KnownDrive>>;
  private readonly platform: string;
  private readonly systemRoot: string;
  private readonly now: () => number;
  private drives: ReadonlyMap<string, KnownDrive> = new Map();
  private reading: Promise<void> | null = null;
  private readAt: number = Number.NEGATIVE_INFINITY;

  public constructor(listAsync: () => Promise<ReadonlyMap<string, KnownDrive>> = () => new DriveTargets(undefined, undefined, Resources.driveListLimit).listAsync(),
    platform: string = process.platform, systemRoot: string = DriveTargets.systemRootOf(process.env),
    now: () => number = () => performance.now()) {
    this.listAsync = listAsync;
    this.platform = platform;
    this.systemRoot = systemRoot;
    this.now = now;
  }

  public find(letter: string): KnownDrive | null {
    void this.refreshAsync();
    if (win32.parse(this.systemRoot).root.toUpperCase().startsWith(letter))
      return new KnownDrive(null);
    return this.drives.get(letter) ?? null;
  }

  public refreshAsync(): Promise<void> {
    if (!Object.isNull(this.reading))
      return this.reading;
    const now = this.now();
    if (this.platform !== Resources.windowsPlatform || now - this.readAt < Resources.driveListAge)
      return Promise.resolve();
    this.readAt = now;
    this.reading = this.readAsync().finally(() => {
      this.reading = null;
    });
    return this.reading;
  }

  private async readAsync(): Promise<void> {
    try {
      this.drives = await this.listAsync();
    }
    catch {
      this.drives = new Map();
    }
  }
}
