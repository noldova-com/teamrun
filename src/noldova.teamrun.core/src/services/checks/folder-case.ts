/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { lstatSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";

import "@noldova/context.core";

import { Resources } from "../../resources.js";
import type { ToolPaths } from "../engine/tool-paths.js";

export class FolderCase {
  private readonly paths: ToolPaths;
  private readonly found: Map<string, boolean> = new Map();

  public constructor(paths: ToolPaths) {
    this.paths = paths;
  }

  public isIgnored(folder: string): boolean {
    let known = this.found.get(folder);
    if (Object.isUndefined(known)) {
      known = this.read(folder);
      this.found.set(folder, known);
    }
    return known;
  }

  private read(folder: string): boolean {
    return this.answerIn(folder) ?? (dirname(folder) !== folder && this.isIgnored(dirname(folder)));
  }

  private answerIn(folder: string): boolean | null {
    try {
      const names = [this.paths.reach(folder)].filter(t => !Object.isNull(t)).flatMap(t => readdirSync(t));
      const name = names.find(t => FolderCase.swapped(t) !== t);
      return Object.isUndefined(name) ? null : !names.includes(FolderCase.swapped(name))
        && !Object.isUndefined(lstatSync(join(folder, FolderCase.swapped(name)), { throwIfNoEntry: false }));
    }
    catch {
      return null;
    }
  }

  private static swapped(name: string): string {
    return name.replace(Resources.letterPattern, t => String([t.toLowerCase(), t.toUpperCase()].find(u => u !== t)));
  }
}
