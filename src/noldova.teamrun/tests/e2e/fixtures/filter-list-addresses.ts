/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import "@noldova/context.core";

export class FilterListAddresses {
  private static readonly PACKAGE: string = path.resolve(import.meta.dirname, "..", "..", "..", "..", "..", "app", "node_modules", "@noldova", "browser");
  private static readonly CODE_EXTENSION: string = ".js";
  private static readonly LIST: RegExp = /filterSources\s*=\s*\[(?<entries>[^\]]*)\]/u;
  private static readonly ENTRY: RegExp = /new FilterSource\(\s*"[^"]+",\s*"(?<address>https:[^"]+)"(?:,\s*(?:true|false))*\s*\)/gu;

  public static read(): readonly string[] {
    const holding = readdirSync(FilterListAddresses.PACKAGE, { recursive: true, encoding: "utf8" })
      .filter(t => t.endsWith(FilterListAddresses.CODE_EXTENSION))
      .map(t => readFileSync(path.join(FilterListAddresses.PACKAGE, t), "utf8"))
      .filter(t => FilterListAddresses.LIST.test(t));
    const [source] = holding;
    if (Object.isUndefined(source) || holding.length > 1)
      throw new Error(`Browser's filter lists are in ${holding.length} of its code files, not in one.`);
    return FilterListAddresses.addressesIn(source);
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
