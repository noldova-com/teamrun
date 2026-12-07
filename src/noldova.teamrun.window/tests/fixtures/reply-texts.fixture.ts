/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Required } from "./required.fixture";

export class ReplyTexts {
  private static readonly TEXT: string = ".nol-markdown-view";
  private static readonly STEPS: string = "nol-teamrun-activity-block";

  public static outsideSteps(root: ParentNode): string[] {
    return [...root.querySelectorAll(ReplyTexts.TEXT)].filter(t => Object.isNull(t.closest(ReplyTexts.STEPS))).map(t => Required.of(t.textContent).trim());
  }

  public static holding(root: ParentNode, phrase: string): HTMLElement | undefined {
    return [...root.querySelectorAll<HTMLElement>(ReplyTexts.TEXT)].find(t => t.textContent?.includes(phrase) === true);
  }

  public static startOf(text: Node): number {
    const range = document.createRange();
    range.selectNodeContents(text);

    return range.getBoundingClientRect().left;
  }
}
