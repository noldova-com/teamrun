/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type BigIntStats, closeSync, constants, existsSync, fstatSync, lstatSync, openSync, readFileSync, readlinkSync, realpathSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";

import "@noldova/context.core";

import type { IPagesHost } from "../../interfaces/pages/i-pages-host.js";
import { FolderRoot } from "../../models/pages/folder-root.js";
import { LocatedFile } from "../../models/pages/located-file.js";
import { PagesResources } from "./pages-resources.js";

export class FolderFiles {
  private readonly roots: readonly FolderRoot[];
  private readonly host: IPagesHost;

  public constructor(folders: readonly string[], host: IPagesHost) {
    this.host = host;
    this.roots = folders.filter(t => existsSync(t)).map(t => new FolderRoot(resolve(t), realpathSync.native(t)));
  }

  public locate(path: string): LocatedFile {
    try {
      return this.follow(path);
    }
    catch {
      return LocatedFile.missing;
    }
  }

  public read(path: string, file: LocatedFile): Buffer | null {
    try {
      return this.readSame(path, file);
    }
    catch {
      return null;
    }
  }

  private readSame(path: string, file: LocatedFile): Buffer | null {
    if (this.host.isHeld(path))
      return null;
    const handle = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      return file.isSame(fstatSync(handle, { bigint: true })) ? readFileSync(handle) : null;
    }
    finally {
      closeSync(handle);
    }
  }

  private follow(path: string): LocatedFile {
    const parts = [path];
    let current = String.empty;
    let last: BigIntStats | null = null;
    let links = 0;
    for (let part = parts.shift(); !Object.isUndefined(part); part = parts.shift()) {
      if (isAbsolute(part)) {
        const target = part;
        const root = this.roots.find(t => t.contains(target));
        if (Object.isUndefined(root))
          return LocatedFile.outside;
        current = root.real;
        parts.unshift(...root.namesTo(target));
        continue;
      }
      const next = join(current, part);
      const found = lstatSync(next, { bigint: true, throwIfNoEntry: false });
      if (Object.isUndefined(found))
        return LocatedFile.missing;
      if (!found.isSymbolicLink()) {
        current = next;
        last = found;
        continue;
      }
      links += 1;
      if (links > PagesResources.maximumLinks)
        return LocatedFile.missing;
      parts.unshift(resolve(current, readlinkSync(next)));
    }
    return Object.isNull(last) || !last.isFile() ? LocatedFile.missing : LocatedFile.at(current, last);
  }
}
