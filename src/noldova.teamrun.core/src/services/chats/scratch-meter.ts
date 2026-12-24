/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Stats } from "node:fs";
import { lstat, opendir } from "node:fs/promises";
import { join } from "node:path";

import "@noldova/context.core";
import { ErrorCode } from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import type { ITimer } from "../../interfaces/i-timer.js";
import { CountedFiles } from "../../models/counted-files.js";
import { Resources } from "../../resources.js";
import { NodeTimer } from "../node-timer.js";

export class ScratchMeter {
  private readonly timer: ITimer;
  private last: Promise<void> = Promise.resolve();
  private reads: number = 0;

  public constructor(timer: ITimer = new NodeTimer()) {
    this.timer = timer;
  }

  public async measureAsync(path: string, signal?: AbortSignal): Promise<number> {
    return (await this.countFilesAsync(path, signal)).size;
  }

  public async countFilesAsync(path: string, signal?: AbortSignal): Promise<CountedFiles> {
    const { promise, resolve } = Promise.withResolvers<void>();
    const before = this.last;
    this.last = promise;
    await before;
    const ended = new AbortController();
    const stop = Object.isUndefined(signal) ? ended.signal : AbortSignal.any([signal, ended.signal]);
    try {
      stop.throwIfAborted();
      return await Promise.race([this.countAsync(path, stop), this.failOnceStuckAsync(stop)]);
    }
    finally {
      ended.abort();
      resolve();
    }
  }

  public static async statAsync(path: string): Promise<Stats | null> {
    try {
      return await lstat(path);
    }
    catch {
      return null;
    }
  }

  public static async holdsAsync(folder: string): Promise<boolean> {
    try {
      const entries = await opendir(folder);
      const first = await entries.read();
      await entries.close();
      return !Object.isNull(first);
    }
    catch {
      return false;
    }
  }

  public static async readNamesAsync(folder: string, takeAsync: (names: readonly string[]) => Promise<void>): Promise<boolean> {
    let names: string[] = [];
    let isWhole = true;
    try {
      for await (const entry of await opendir(folder)) {
        names.push(entry.name);
        if (names.length < Resources.scratchReadsAtOnce)
          continue;
        const full = names;
        names = [];
        await takeAsync(full);
      }
    }
    catch (error) {
      if (!ScratchMeter.isSystemError(error))
        throw error;
      isWhole = false;
    }
    if (names.length > 0)
      await takeAsync(names);
    return isWhole;
  }

  private async failOnceStuckAsync(signal: AbortSignal): Promise<never> {
    let before: number;
    do {
      before = this.reads;
      await this.timer.delayAsync(Resources.scratchStuckTime, signal);
    } while (this.reads !== before);
    throw new ServiceException(ErrorCode.Unavailable, Resources.scratchCountStuck, []);
  }

  private async countAsync(path: string, signal: AbortSignal): Promise<CountedFiles> {
    const root = await ScratchMeter.statAsync(path);
    if (Object.isNull(root))
      return new CountedFiles(0, 0, 0, 0, false);
    if (!root.isDirectory())
      return new CountedFiles(root.size, 1, root.mtimeMs, ScratchMeter.touchOf(root), true);
    let size = 0;
    let files = 0;
    let changedAt = 0;
    let touchedAt = ScratchMeter.touchOf(root);
    let isWhole = true;
    const folders = [path];
    for (let folder = folders.pop(); !Object.isUndefined(folder); folder = folders.pop()) {
      const current = folder;
      const isRead = await ScratchMeter.readNamesAsync(current, async names => {
        signal.throwIfAborted();
        this.reads++;
        await Promise.all(names.map(async name => {
          const item = join(current, name);
          const stats = await ScratchMeter.statAsync(item);
          if (Object.isNull(stats)) {
            isWhole = false;
            return;
          }
          touchedAt = Math.max(touchedAt, ScratchMeter.touchOf(stats));
          if (!stats.isDirectory()) {
            size += stats.size;
            files++;
            changedAt = Math.max(changedAt, stats.mtimeMs);
          }
          else if (stats.dev === root.dev)
            folders.push(item);
          else
            isWhole = false;
        }));
      });
      isWhole &&= isRead;
    }
    return new CountedFiles(size, files, changedAt, touchedAt, isWhole);
  }

  private static touchOf(stats: Stats): number {
    return Math.max(stats.mtimeMs, stats.ctimeMs);
  }

  private static isSystemError(error: unknown): boolean {
    return error instanceof Error && "syscall" in error;
  }
}
