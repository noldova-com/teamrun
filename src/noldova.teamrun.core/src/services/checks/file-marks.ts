/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createHash } from "node:crypto";
import { type FileHandle, open, stat } from "node:fs/promises";
import { resolve } from "node:path";

import "@noldova/context.core";

import { Resources } from "../../resources.js";
import { FileSystemErrors } from "../engine/file-system-errors.js";
import { ToolPaths } from "../engine/tool-paths.js";
import { HeldDatabases } from "../held-databases.js";

export class FileMarks {
  public static async readAsync(folder: string, paths: readonly string[], signal?: AbortSignal): Promise<ReadonlyMap<string, string | null>> {
    const tools = new ToolPaths([folder]);
    const marks = new Map(paths.map((t): [string, string | null] => [t, Resources.unreadFileMark]));
    const left = paths.values();
    await Promise.all(Array.from({ length: Resources.filesMarkedAtOnce }, () => FileMarks.markLeftAsync(folder, tools, left, marks, signal)));
    return marks;
  }

  public static async changedSinceAsync(folder: string, marks: ReadonlyMap<string, string | null>): Promise<readonly string[]> {
    return FileMarks.changedOf(marks, await FileMarks.readAsync(folder, [...marks.keys()]));
  }

  public static changedOf(marks: ReadonlyMap<string, string | null>, now: ReadonlyMap<string, string | null>): readonly string[] {
    return [...marks].filter(([path, mark]) => Resources.marksWithoutContent.includes(mark) || now.get(path) !== mark).map(([path]) => path);
  }

  public static uncomparedOf(marks: ReadonlyMap<string, string | null>, now: ReadonlyMap<string, string | null>): readonly string[] {
    return [...now].filter(([path, mark]) => [mark, marks.get(path) ?? null].some(t => Resources.marksWithoutContent.includes(t))).map(([path]) => path);
  }

  private static async markLeftAsync(folder: string, tools: ToolPaths, left: Iterable<string>, marks: Map<string, string | null>,
    signal: AbortSignal | undefined): Promise<void> {
    for (const path of left) {
      signal?.throwIfAborted();
      const reached = tools.reach(resolve(folder, path));
      if (!Object.isNull(reached))
        marks.set(path, await FileMarks.markOfAsync(reached, signal));
    }
  }

  private static async markOfAsync(path: string, signal: AbortSignal | undefined): Promise<string | null> {
    try {
      const seen = await stat(path, { bigint: true });
      if (!seen.isFile())
        return Resources.noFileMark;
      if (await HeldDatabases.includesAsync(path))
        return Resources.unreadFileMark;
      const file = await open(path, Resources.nonBlockingReadFlags);
      try {
        const { dev, ino, size } = await file.stat({ bigint: true });
        return dev === seen.dev && ino === seen.ino ? await FileMarks.hashAsync(file, Number(size), signal) : Resources.unreadFileMark;
      }
      finally {
        await file.close();
      }
    }
    catch (error) {
      signal?.throwIfAborted();
      return FileSystemErrors.isMissing(error) ? null : Resources.unreadFileMark;
    }
  }

  private static async hashAsync(file: FileHandle, size: number, signal: AbortSignal | undefined): Promise<string> {
    const hash = createHash(Resources.keyDigestAlgorithm);
    const buffer = Buffer.allocUnsafe(Math.min(size + 1, Resources.markedFileReadLength));
    for (let read = buffer.length; read > 0;) {
      read = (await file.read(buffer, 0, buffer.length, null)).bytesRead;
      signal?.throwIfAborted();
      hash.update(buffer.subarray(0, read));
    }
    return hash.digest("base64");
  }
}
