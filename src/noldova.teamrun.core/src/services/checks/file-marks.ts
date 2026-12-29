/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { resolve } from "node:path";

import "@noldova/context.core";

import { Resources } from "../../resources.js";
import { FileSystemErrors } from "../engine/file-system-errors.js";
import { ToolPaths } from "../engine/tool-paths.js";
import { HeldDatabases } from "../held-databases.js";

export class FileMarks {
  public static async readAsync(folder: string, paths: readonly string[], signal?: AbortSignal): Promise<ReadonlyMap<string, string | null>> {
    const tools = new ToolPaths([folder]);
    const marks = new Map<string, string | null>();
    for (const path of paths) {
      signal?.throwIfAborted();
      marks.set(path, await FileMarks.markOfAsync(tools.reach(resolve(folder, path)), signal));
    }
    return marks;
  }

  public static async changedSinceAsync(folder: string, marks: ReadonlyMap<string, string | null>): Promise<readonly string[]> {
    const now = await FileMarks.readAsync(folder, [...marks.keys()]);
    return [...marks].filter(([path, mark]) => mark === Resources.unreadFileMark || now.get(path) !== mark).map(([path]) => path);
  }

  private static async markOfAsync(path: string | null, signal: AbortSignal | undefined): Promise<string | null> {
    try {
      if (Object.isNull(path) || !(await stat(path)).isFile() || await HeldDatabases.includesAsync(path))
        return Resources.unreadFileMark;
      const hash = createHash(Resources.keyDigestAlgorithm);
      for await (const chunk of createReadStream(path, { signal }))
        hash.update(chunk);
      return hash.digest("base64");
    }
    catch (error) {
      signal?.throwIfAborted();
      return FileSystemErrors.isMissing(error) ? null : Resources.unreadFileMark;
    }
  }
}
