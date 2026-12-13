/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { isAbsolute, relative, sep } from "node:path";

import "@noldova/context.core";

import { PagesResources } from "../../services/pages/pages-resources.js";

export class FolderRoot {
  public readonly real: string;
  public readonly path: string;

  public constructor(path: string, real: string) {
    this.path = path;
    this.real = real;
  }

  public contains(path: string): boolean {
    return this.bases.some(t => FolderRoot.isInside(t, path));
  }

  public namesTo(path: string): readonly string[] {
    return this.bases.filter(t => FolderRoot.isInside(t, path)).slice(0, 1).flatMap(t => relative(t, path).split(sep)).filter(t => t.length > 0);
  }

  private get bases(): readonly string[] {
    return [this.real, this.path];
  }

  private static isInside(folder: string, path: string): boolean {
    const away = relative(folder, path);
    return !isAbsolute(away) && !PagesResources.parentPath.test(away);
  }
}
