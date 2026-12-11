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

export class AntigravityFeedAddress {
  private static readonly RESOURCES: string = path.join(import.meta.dirname, "..", "..", "..", "..", "noldova.teamrun.providers", "src", "resources.ts");
  private static readonly ADDRESS: RegExp = /antigravityFeedAddress: string = "([^"]+)"/u;

  public static read(): string {
    const found = AntigravityFeedAddress.ADDRESS.exec(readFileSync(AntigravityFeedAddress.RESOURCES, "utf8"));
    if (Object.isNull(found) || Object.isUndefined(found[1]))
      throw new Error(`${AntigravityFeedAddress.RESOURCES} names no Antigravity feed address.`);
    return found[1];
  }
}
