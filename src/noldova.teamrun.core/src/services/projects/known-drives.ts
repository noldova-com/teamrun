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

  private readonly listAsync: (stopped: AbortSignal) => Promise<DriveList>;
  private readonly platform: string;
  private readonly systemRoot: string;
  private readonly now: () => number;
  private readonly isLocalAsync: (letter: string, stopped: AbortSignal) => Promise<boolean | null>;
  private readonly unlisted: Map<string, boolean> = new Map();
  private readonly askedAt: Map<string, number> = new Map();
  private list: DriveList = new DriveList();
  private reading: Promise<void> | null = null;
  private asking: AbortController | null = null;
  private readAt: number = Number.NEGATIVE_INFINITY;

  public constructor(listAsync: (stopped: AbortSignal) => Promise<DriveList> =
    t => new DriveTargets(undefined, undefined, Resources.driveListLimit, t).listAsync(),
    platform: string = process.platform, systemRoot: string = DriveTargets.systemRootOf(process.env),
    now: () => number = () => performance.now(),
    isLocalAsync: (letter: string, stopped: AbortSignal) => Promise<boolean | null> =
      (letter, stopped) => new DriveTargets(undefined, undefined, Resources.driveKindLimit, stopped).isLocalAsync(letter)) {
    this.listAsync = listAsync;
    this.platform = platform;
    this.systemRoot = systemRoot;
    this.now = now;
    this.isLocalAsync = isLocalAsync;
  }

  public start(): void {
    if (this.platform === Resources.windowsPlatform)
      this.asking ??= new AbortController();
  }

  public stop(): void {
    this.asking?.abort();
    this.asking = null;
    this.reading = null;
    this.readAt = Number.NEGATIVE_INFINITY;
    this.list = new DriveList();
    this.unlisted.clear();
    this.askedAt.clear();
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
    if (Object.isNull(this.asking) || now - this.readAt < Resources.driveListAge)
      return Promise.resolve();
    this.readAt = now;
    this.reading = this.readAsync(this.asking.signal);
    return this.reading;
  }

  public async learnAsync(letter: string): Promise<void> {
    const stopped = this.asking?.signal;
    await this.refreshAsync();
    if (Object.isUndefined(stopped) || stopped.aborted || !this.list.lacks(letter) || this.unlisted.has(letter)
      || this.now() - (this.askedAt.get(letter) ?? Number.NEGATIVE_INFINITY) < Resources.driveListAge)
      return;
    this.askedAt.set(letter, Number.POSITIVE_INFINITY);
    const isLocal = await this.isLocalAsync(letter, stopped).catch(() => null);
    if (stopped.aborted)
      return;
    if (!Object.isNull(isLocal) && this.list.lacks(letter))
      this.unlisted.set(letter, isLocal);
    this.askedAt.set(letter, this.now());
  }

  private async readAsync(stopped: AbortSignal): Promise<void> {
    const list = await this.listAsync(stopped).catch(() => new DriveList());
    if (stopped.aborted)
      return;
    this.list = list;
    this.reading = null;
    for (const letter of [...this.unlisted.keys()].filter(t => !this.list.lacks(t)))
      this.unlisted.delete(letter);
  }
}
