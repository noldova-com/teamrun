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

import { Resources } from "../../resources.js";

export class ScratchMeter {
  private last: Promise<void> = Promise.resolve();

  public async measureAsync(path: string, signal?: AbortSignal): Promise<number> {
    const { promise, resolve } = Promise.withResolvers<void>();
    const before = this.last;
    this.last = promise;
    await before;
    try {
      signal?.throwIfAborted();
      return await ScratchMeter.countAsync(path, signal);
    }
    finally {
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

  public static async readNamesAsync(folder: string, takeAsync: (names: readonly string[]) => Promise<void>): Promise<void> {
    let names: string[] = [];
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
    }
    if (names.length > 0)
      await takeAsync(names);
  }

  private static async countAsync(path: string, signal: AbortSignal | undefined): Promise<number> {
    const root = await ScratchMeter.statAsync(path);
    if (Object.isNull(root))
      return 0;
    if (!root.isDirectory())
      return root.size;
    let size = 0;
    const folders = [path];
    for (let folder = folders.pop(); !Object.isUndefined(folder); folder = folders.pop()) {
      const current = folder;
      await ScratchMeter.readNamesAsync(current, async names => {
        signal?.throwIfAborted();
        await Promise.all(names.map(async name => {
          const item = join(current, name);
          const stats = await ScratchMeter.statAsync(item);
          if (Object.isNull(stats))
            return;
          if (!stats.isDirectory())
            size += stats.size;
          else if (stats.dev === root.dev)
            folders.push(item);
        }));
      });
    }
    return size;
  }

  private static isSystemError(error: unknown): boolean {
    return error instanceof Error && "syscall" in error;
  }
}
