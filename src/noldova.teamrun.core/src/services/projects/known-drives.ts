/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { win32 } from "node:path";

import "@noldova/context.core";

import { DriveList } from "../../models/drive-list.js";
import { KnownDrive } from "../../models/known-drive.js";
import { Resources } from "../../resources.js";
import { DriveTargets } from "./drive-targets.js";

export class KnownDrives {
  public static readonly shared: KnownDrives = new KnownDrives();

  private readonly listAsync: () => Promise<DriveList>;
  private readonly platform: string;
  private readonly systemRoot: string;
  private readonly now: () => number;
  private readonly isLocalAsync: (letter: string) => Promise<boolean | null>;
  private readonly unlisted: Map<string, boolean> = new Map();
  private readonly askedAt: Map<string, number> = new Map();
  private list: DriveList = new DriveList();
  private reading: Promise<void> | null = null;
  private readAt: number = Number.NEGATIVE_INFINITY;

  public constructor(listAsync: () => Promise<DriveList> = () => new DriveTargets(undefined, undefined, Resources.driveListLimit).listAsync(),
    platform: string = process.platform, systemRoot: string = DriveTargets.systemRootOf(process.env),
    now: () => number = () => performance.now(),
    isLocalAsync: (letter: string) => Promise<boolean | null> = t => new DriveTargets(undefined, undefined, Resources.driveKindLimit).isLocalAsync(t)) {
    this.listAsync = listAsync;
    this.platform = platform;
    this.systemRoot = systemRoot;
    this.now = now;
    this.isLocalAsync = isLocalAsync;
  }

  public find(letter: string): KnownDrive | null {
    if (win32.parse(this.systemRoot).root.toUpperCase().startsWith(letter))
      return new KnownDrive(null);
    void this.learnAsync(letter);
    return this.list.drives.get(letter) ?? (this.unlisted.get(letter) === true ? new KnownDrive(null) : null);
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

  public async learnAsync(letter: string): Promise<void> {
    await this.refreshAsync();
    if (this.platform !== Resources.windowsPlatform || !this.list.lacks(letter) || this.unlisted.has(letter)
      || this.now() - (this.askedAt.get(letter) ?? Number.NEGATIVE_INFINITY) < Resources.driveListAge)
      return;
    this.askedAt.set(letter, Number.POSITIVE_INFINITY);
    const isLocal = await this.isLocalAsync(letter).catch(() => null);
    if (!Object.isNull(isLocal) && this.list.lacks(letter))
      this.unlisted.set(letter, isLocal);
    this.askedAt.set(letter, this.now());
  }

  private async readAsync(): Promise<void> {
    try {
      this.list = await this.listAsync();
    }
    catch {
      this.list = new DriveList();
    }
    for (const letter of [...this.unlisted.keys()].filter(t => !this.list.lacks(t)))
      this.unlisted.delete(letter);
  }
}
