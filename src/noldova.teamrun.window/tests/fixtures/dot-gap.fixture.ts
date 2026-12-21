/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Required } from "./required.fixture";

export class DotGap {
  public static readonly rems: number = 0.3125;

  public static textLeftOf(words: HTMLElement): number {
    const walker = document.createTreeWalker(words, NodeFilter.SHOW_TEXT);
    const text = document.createRange();
    text.selectNodeContents(Required.of(walker.nextNode()));
    return text.getBoundingClientRect().left;
  }

  public static ofRem(dot: HTMLElement, wordsLeft: number): number {
    const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
    return Math.round((wordsLeft - dot.getBoundingClientRect().right) / rem * 10_000) / 10_000;
  }

  public static lookOf(dot: HTMLElement): readonly (string | number)[] {
    const look = getComputedStyle(dot);
    const { width, height } = dot.getBoundingClientRect();
    return [Math.round(width * 100) / 100, Math.round(height * 100) / 100, look.borderTopColor, look.animationDuration];
  }
}
