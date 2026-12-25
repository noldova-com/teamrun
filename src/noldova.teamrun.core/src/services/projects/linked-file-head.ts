/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { lstat, open } from "node:fs/promises";
import { basename, dirname, join, relative, sep } from "node:path";

import { LinkedFile } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources.js";
import { HeldDatabases } from "../held-databases.js";

export class LinkedFileHead {
  public static async readAsync(path: string, within: string): Promise<LinkedFile | null> {
    const parts = relative(within, path).split(sep).filter(t => t.length > 0);
    let current = within;
    for (const [index, part] of parts.entries()) {
      current = join(current, part);
      const entry = await lstat(current).catch(() => null);
      if (Object.isNull(entry) || entry.isSymbolicLink())
        return null;
      if (index < parts.length - 1 ? !entry.isDirectory() : !entry.isFile())
        return null;
      if (index === parts.length - 1)
        return await LinkedFileHead.fileOfAsync(current, within, entry.mtime);
    }
    return null;
  }

  private static async fileOfAsync(path: string, within: string, changed: Date): Promise<LinkedFile> {
    const head = await LinkedFileHead.headOfAsync(path);
    const folder = [basename(within), ...relative(within, dirname(path)).split(sep)].filter(t => t.length > 0).join(Resources.linkedFileFolderSeparator);
    return new LinkedFile(basename(path), folder, LinkedFileHead.linesOf(head), changed.toISOString(), path);
  }

  private static async headOfAsync(path: string): Promise<Uint8Array> {
    if (await HeldDatabases.includesAsync(path))
      return new Uint8Array();
    const file = await open(path, "r");
    try {
      const head = new Uint8Array(Resources.maximumLinkedFileBytes);
      const read = await file.read(head, 0, head.length, 0);
      return head.subarray(0, read.bytesRead);
    }
    finally {
      await file.close();
    }
  }

  private static linesOf(head: Uint8Array): string | null {
    if (head.includes(0))
      return null;
    const lines = new TextDecoder().decode(head).split(Resources.linkedFileLineBreakPattern).slice(0, Resources.maximumLinkedFileLines)
      .join(Resources.linkedFileLineBreak).trimEnd();
    return lines.trim().length === 0 ? null : lines;
  }
}
