/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Required } from "./required.fixture";

export class WordPoint {
  private constructor(
    public readonly clientX: number,
    public readonly clientY: number
  ) {
  }

  public static on(element: HTMLElement): WordPoint {
    const line = WordPoint.lineOf(element);
    return new WordPoint(line.left + line.width / 2, line.top + line.height / 2);
  }

  public static after(element: HTMLElement): WordPoint {
    const line = WordPoint.lineOf(element);
    return new WordPoint(line.right + 8, line.top + line.height / 2);
  }

  private static lineOf(element: HTMLElement): DOMRect {
    const range = element.ownerDocument.createRange();
    range.selectNodeContents(element);
    return Required.of([...range.getClientRects()].at(-1));
  }
}
