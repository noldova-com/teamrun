/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { open } from "node:fs/promises";

import "@noldova/context.core";

import { PackageException } from "./package.exception.ts";

export class AppArchive {
  private static readonly SIZES: number = 16;
  private static readonly LENGTH_OFFSET: number = 12;

  public static async listAsync(archive: string): Promise<readonly string[]> {
    const file = await open(archive);
    try {
      const sizes = Buffer.alloc(AppArchive.SIZES);
      await file.read(sizes, 0, sizes.length, 0);
      const header = Buffer.alloc(sizes.readUInt32LE(AppArchive.LENGTH_OFFSET));
      const { bytesRead } = await file.read(header, 0, header.length, sizes.length);
      const files = bytesRead < header.length || bytesRead === 0 ? [] : AppArchive.filesOf(JSON.parse(header.toString("utf8")), "").filter(t => t.length > 0);
      if (files.length === 0)
        throw new PackageException(`${archive} lists no files, so what it holds can't be checked.`);
      return files;
    }
    finally {
      await file.close();
    }
  }

  private static filesOf(entry: unknown, at: string): readonly string[] {
    if (!Object.isObject(entry) || !("files" in entry) || !Object.isObject(entry.files))
      return [at];
    return Object.entries(entry.files).flatMap(([name, inner]) => AppArchive.filesOf(inner, `${at}/${name}`));
  }
}
