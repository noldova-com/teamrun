/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Required } from "./required.fixture";

export class BubbleLook {
  public readonly boxHeight: number;
  public readonly fromBox: readonly number[];
  public readonly gaps: readonly number[];
  public readonly buttonWidths: readonly number[];
  public readonly buttonHeights: readonly number[];
  public readonly timeEnd: number;
  public readonly timeSize: string;
  public readonly timeColor: string;

  public constructor(box: DOMRect, buttons: readonly DOMRect[], time: DOMRect, timeStyle: CSSStyleDeclaration) {
    const row = [...buttons, time];
    this.boxHeight = BubbleLook.round(box.height);
    this.fromBox = row.map(t => BubbleLook.round((t.top + t.bottom) / 2 - box.bottom));
    this.gaps = row.slice(1).map((t, index) => BubbleLook.round(t.left - Required.of(row[index]).right));
    this.buttonWidths = buttons.map(t => BubbleLook.round(t.width));
    this.buttonHeights = buttons.map(t => BubbleLook.round(t.height));
    this.timeEnd = BubbleLook.round(box.right - time.right);
    this.timeSize = timeStyle.fontSize;
    this.timeColor = timeStyle.color;
  }

  public static of(bubble: HTMLElement): BubbleLook {
    const time = Required.of(bubble.querySelector(".nol-message-footer time"));
    return new BubbleLook(Required.of(bubble.querySelector(".nol-message-content")).getBoundingClientRect(),
      [...bubble.querySelectorAll(".nol-message-footer button")].map(t => t.getBoundingClientRect()), time.getBoundingClientRect(), getComputedStyle(time));
  }

  private static round(value: number): number {
    return Math.round(value * 10) / 10;
  }
}
