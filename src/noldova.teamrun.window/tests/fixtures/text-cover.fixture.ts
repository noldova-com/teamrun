/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class TextCover {
  public static of(buttons: readonly Element[], texts: readonly Element[]): readonly string[] {
    const lines = texts.flatMap(t => TextCover.linesOf(t));
    return buttons.filter(button => {
      const box = button.getBoundingClientRect();
      return lines.some(t => t.left < box.right - 0.5 && t.right > box.left + 0.5 && t.top < box.bottom - 0.5 && t.bottom > box.top + 0.5);
    }).map(t => t.getAttribute("aria-label") ?? t.className);
  }

  public static isUnder(part: Element, box: Element): boolean {
    return part.getBoundingClientRect().top >= box.getBoundingClientRect().bottom - 0.5;
  }

  public static areInOneRow(parts: readonly Element[]): boolean {
    const middles = parts.map(t => (t.getBoundingClientRect().top + t.getBoundingClientRect().bottom) / 2);
    return Math.max(...middles) - Math.min(...middles) <= 1;
  }

  public static lineCountOf(text: Element): number {
    return new Set(TextCover.linesOf(text).map(t => Math.round(t.top))).size;
  }

  private static linesOf(text: Element): readonly DOMRect[] {
    const walker = document.createTreeWalker(text, NodeFilter.SHOW_TEXT);
    const lines: DOMRect[] = [];
    while (walker.nextNode()) {
      const range = document.createRange();
      range.selectNodeContents(walker.currentNode);
      lines.push(...[...range.getClientRects()].filter(t => t.width > 0));
    }
    return lines;
  }
}
