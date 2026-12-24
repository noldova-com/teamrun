/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../resources.js";

export class CommandOutputDecoder {
  public static decode(text: string): string {
    let last: string = String.empty;
    let end = 0;
    return text.replace(Resources.utf16RunPattern, (run: string, mark: string, pairs: string, start: number) => {
      const goesOn = start === end && last.length === Resources.longestUtf16Run && last.startsWith(Resources.nulCharacter) === pairs.startsWith(Resources.nulCharacter);
      last = pairs;
      end = start + run.length;
      return goesOn || mark.length > 0 || pairs.length >= Resources.minimumUtf16Run * 2 ? pairs.replace(Resources.utf16PairPattern, "$1$2") : run;
    });
  }
}
