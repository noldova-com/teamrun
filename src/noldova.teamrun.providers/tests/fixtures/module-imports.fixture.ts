/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFileSync } from "node:fs";
import { relative } from "node:path";
import { fileURLToPath } from "node:url";

import "@noldova/context.core";

export class ModuleImports {
  private static readonly IMPORT: RegExp = /^(?:import|export)\s+(?:[^"';]*?\sfrom\s+)?["']([^"']+)["']/gmu;

  public static loadedBy(script: URL): readonly string[] {
    const folder = fileURLToPath(new URL(".", script));
    const files = new Map<string, URL>([[script.href, script]]);
    const packages = new Set<string>();
    for (const file of files.values())
      for (const [, name] of readFileSync(file, "utf8").matchAll(ModuleImports.IMPORT)) {
        if (Object.isUndefined(name))
          continue;
        if (!name.startsWith(".")) {
          packages.add(name);
          continue;
        }
        const next = new URL(name, file);
        files.set(next.href, next);
      }
    return [...[...files.values()].map(t => relative(folder, fileURLToPath(t)).replaceAll("\\", "/")), ...packages].toSorted();
  }
}
