/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createHash, randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, rename, rm, stat, utimes, writeFile } from "node:fs/promises";
import { dirname, join, parse, relative } from "node:path";

import "@noldova/context.core";

import { Resources } from "../../resources.js";

export class ClaudeMemoryMerge {
  public static async mergeAsync(target: string, sources: readonly string[]): Promise<void> {
    const found = new Map<string, { readonly file: string; readonly modified: number }[]>();
    for (const source of sources)
      for (const file of await ClaudeMemoryMerge.filesOfAsync(source)) {
        const name = relative(source, file);
        const copies = found.get(name) ?? [];
        copies.push({ file, modified: (await stat(file)).mtimeMs });
        found.set(name, copies);
      }
    for (const [name, copies] of found)
      if (name === Resources.claudeMemoryIndexFile)
        await ClaudeMemoryMerge.mergeIndexAsync(join(target, name), copies.toSorted((a, b) => b.modified - a.modified));
      else
        await ClaudeMemoryMerge.mergeFileAsync(join(target, name), copies.reduce((newest, t) => t.modified > newest.modified ? t : newest));
  }

  private static async mergeFileAsync(into: string, newest: { readonly file: string; readonly modified: number }): Promise<void> {
    const current = await ClaudeMemoryMerge.readOrNullAsync(into);
    const text = await readFile(newest.file, Resources.utf8Encoding);
    if (Object.isNull(current)) {
      await ClaudeMemoryMerge.writeAsync(into, text, newest.modified);
      return;
    }
    if (current === text || (await stat(into)).mtimeMs >= newest.modified)
      return;
    const kept = ClaudeMemoryMerge.keptNameOf(into, text);
    if (Object.isNull(await ClaudeMemoryMerge.readOrNullAsync(kept)))
      await ClaudeMemoryMerge.writeAsync(kept, text, newest.modified);
  }

  private static keptNameOf(file: string, text: string): string {
    const parts = parse(file);
    const hash = createHash(Resources.sha256Algorithm).update(text).digest(Resources.hexEncoding).slice(0, Resources.claudeMemoryCopyHashLength);
    return join(parts.dir, `${parts.name}${Resources.claudeMemoryCopyInfix}${hash}${parts.ext}`);
  }

  private static async mergeIndexAsync(into: string, newestFirst: readonly { readonly file: string; readonly modified: number }[]): Promise<void> {
    const current = await ClaudeMemoryMerge.readOrNullAsync(into);
    const texts = await Promise.all(newestFirst.map(t => readFile(t.file, Resources.utf8Encoding)));
    const base = current ?? texts.reduce(newest => newest);
    const seen = new Set(base.split(Resources.claudeMemoryLineBreak));
    const added: string[] = [];
    for (const text of texts)
      for (const line of text.split(Resources.claudeMemoryLineBreak))
        if (!String.isNullOrWhitespace(line) && !seen.has(line)) {
          seen.add(line);
          added.push(line);
        }
    if (!Object.isNull(current) && added.length === 0)
      return;
    const joined = added.length === 0 ? base
      : `${base}${base.length === 0 || base.endsWith(Resources.lineSeparator) ? String.empty : Resources.lineSeparator}${added.join(Resources.lineSeparator)}${Resources.lineSeparator}`;
    await ClaudeMemoryMerge.writeAsync(into, joined, Math.max(...newestFirst.map(t => t.modified)));
  }

  private static async filesOfAsync(folder: string): Promise<readonly string[]> {
    try {
      const entries = await readdir(folder, { recursive: true, withFileTypes: true });
      return entries.filter(t => t.isFile() && !t.name.endsWith(Resources.sessionCopyExtension)).map(t => join(t.parentPath, t.name));
    }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === Resources.missingFileCode)
        return [];
      throw error;
    }
  }

  private static async readOrNullAsync(file: string): Promise<string | null> {
    try {
      return await readFile(file, Resources.utf8Encoding);
    }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === Resources.missingFileCode)
        return null;
      throw error;
    }
  }

  private static async writeAsync(file: string, text: string, modified: number): Promise<void> {
    const temporary = `${file}.${randomUUID()}${Resources.sessionCopyExtension}`;
    await mkdir(dirname(file), { recursive: true });
    try {
      await writeFile(temporary, text, Resources.utf8Encoding);
      await utimes(temporary, new Date(modified), new Date(modified));
      await rename(temporary, file);
    }
    finally {
      await rm(temporary, { force: true });
    }
  }
}
