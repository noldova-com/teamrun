/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFileSync } from "node:fs";
import path from "node:path";

export class FilterListAddresses {
  private static readonly RESOURCES: string = path.resolve(import.meta.dirname, "..", "..", "..", "..", "..",
    "app", "node_modules", "@noldova", "browser", "src", "resources.js");
  private static readonly ADDRESS: RegExp = /new FilterSource\(\s*"[^"]+",\s*"(?<address>https:[^"]+)"/gu;

  public static read(): readonly string[] {
    const found = [...readFileSync(FilterListAddresses.RESOURCES, "utf8").matchAll(FilterListAddresses.ADDRESS)].flatMap(t => t.groups?.["address"] ?? []);
    if (found.length === 0)
      throw new Error(`${FilterListAddresses.RESOURCES} names no filter list.`);
    return found;
  }
}
