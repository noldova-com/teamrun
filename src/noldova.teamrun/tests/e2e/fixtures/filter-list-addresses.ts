/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFileSync } from "node:fs";
import path from "node:path";

import "@noldova/context.core";

export class FilterListAddresses {
  private static readonly RESOURCES: string = path.resolve(import.meta.dirname, "..", "..", "..", "..", "..",
    "app", "node_modules", "@noldova", "browser", "src", "resources.js");
  private static readonly LIST: RegExp = /filterSources\s*=\s*\[(?<entries>[^\]]*)\]/u;
  private static readonly ENTRY: RegExp = /new FilterSource\(\s*"[^"]+",\s*"(?<address>https:[^"]+)"(?:,\s*(?:true|false))*\s*\)/gu;

  public static read(): readonly string[] {
    return FilterListAddresses.addressesIn(readFileSync(FilterListAddresses.RESOURCES, "utf8"));
  }

  public static addressesIn(source: string): readonly string[] {
    const entries = FilterListAddresses.LIST.exec(source)?.groups?.["entries"];
    if (Object.isUndefined(entries))
      throw new Error("Browser's resources name no filter lists.");
    const unread = entries.replace(FilterListAddresses.ENTRY, String.empty).replace(/^[\s,]+|[\s,]+$/gu, String.empty);
    if (unread.length > 0)
      throw new Error(`Browser's filter lists have an entry whose address can't be read: ${unread}`);
    const found = [...entries.matchAll(FilterListAddresses.ENTRY)].flatMap(t => t.groups?.["address"] ?? []);
    if (found.length === 0)
      throw new Error("Browser's list of filter lists is empty.");
    return found;
  }
}
