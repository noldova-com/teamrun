/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AccessibilityFixture } from "./accessibility.fixture";
import { PartReads } from "./part-reads.fixture";
import { Required } from "./required.fixture";
import { Wait } from "./wait.fixture";

export class RowInView {
  private static readonly widths: readonly number[] = [1000, 420, 300, 257, 144, 257, 700, 144, 1000];
  private static readonly settlingFrames: number = 3;

  public static async expectResizedAsync(page: HTMLElement, rows: () => readonly Element[], name: string, facts: string, actions: readonly number[]): Promise<void> {
    page.style.display = "block";
    for (const width of RowInView.widths) {
      page.style.width = `${width}px`;
      await AccessibilityFixture.framesAsync(RowInView.settlingFrames);
      await Wait.until(() => {
        expect(rows().length).toBe(actions.length);
        for (const [index, row] of rows().entries())
          RowInView.expect(page, row, name, facts, Required.of(actions[index]), `${width}px, row ${index}`);
      });
    }
  }

  public static expect(page: Element, row: Element, name: string, facts: string, actions: number, where: string = ""): void {
    const room = page.getBoundingClientRect();
    const title = PartReads.one(row, name).getBoundingClientRect();
    const under = PartReads.one(row, facts).getBoundingClientRect();
    const buttons = [...row.querySelectorAll("button")];
    const last = [...row.querySelectorAll("button.nol-button-secondary")].map(t => t.getBoundingClientRect());
    const words = RowInView.textsOf(row);
    const boxes = [...words.flatMap(t => RowInView.boxesOf(t)), ...buttons.map(t => t.getBoundingClientRect())];

    expect(last.length, `${where}: its buttons`).toBe(actions);
    expect(words.length, `${where}: its texts`).toBeGreaterThan(1);
    expect(Math.min(...boxes.map(t => t.left)) - room.left, `${where}: the start`).toBeGreaterThanOrEqual(-1);
    expect(Math.max(...boxes.map(t => t.right)) - room.right, `${where}: the end`).toBeLessThanOrEqual(1);
    if (actions > 0)
      expect(Math.abs(Required.of(last.at(-1)).right - room.right), `${where}: the last button's end`).toBeLessThanOrEqual(1);
    for (const button of buttons)
      for (const text of words.filter(t => !button.contains(t)))
        expect(RowInView.boxesOf(text).some(t => RowInView.isOver(t, button.getBoundingClientRect())), `${where}: ${text.data.trim()} under a button`).toBe(false);
    expect(under.top, `${where}: the facts' top`).toBeGreaterThanOrEqual(title.bottom - 1);
    expect(Math.abs(under.left - title.left), `${where}: the facts' start`).toBeLessThanOrEqual(1);
  }

  private static textsOf(row: Element): Text[] {
    const texts: Text[] = [];
    const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); !Object.isNull(node); node = walker.nextNode())
      if (node instanceof Text && node.data.trim().length > 0 && Object.isNull(node.parentElement?.closest(".material-symbols-rounded") ?? null))
        texts.push(node);
    return texts;
  }

  private static boxesOf(text: Text): DOMRect[] {
    const range = document.createRange();
    range.selectNodeContents(text);
    return [...range.getClientRects()].filter(t => t.width > 0);
  }

  private static isOver(one: DOMRect, other: DOMRect): boolean {
    return one.left < other.right - 1 && other.left < one.right - 1 && one.top < other.bottom - 1 && other.top < one.bottom - 1;
  }
}
