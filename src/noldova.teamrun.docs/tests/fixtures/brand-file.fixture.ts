/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { commands } from "vitest/browser";

import type { ServedMark } from "./served-mark";

export class BrandFileFixture {
  public static async servedAsync(marks: readonly ServedMark[]): Promise<readonly string[]> {
    const served: string[] = [];
    for (const mark of marks) {
      const response = await fetch(new URL(mark.href, document.baseURI));
      const bytes = new Uint8Array(await response.arrayBuffer());
      const packaged = await commands.readFile(`../../node_modules/@noldova/brand/${mark.packagedFile}`, "base64");
      const same = bytes.length > 0 && btoa(Array.from(bytes, t => String.fromCharCode(t)).join(String.empty)) === packaged;
      served.push(`${mark.href} ${response.status} ${same}`);
    }
    return served;
  }
}
