/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { onTestFinished } from "vitest";

import { RowWords } from "../../../src/app/components/row-words";

describe("RowWords", () => {
  it("doesn't call words outside a row cut", () => {
    expect(RowWords.areCut(document.createElement("span"), ".row", ".arrow")).toBe(false);
  });

  it("counts the room beside words without the arrow's, and with that of other words after them", () => {
    const row = document.createElement("div");
    row.style.cssText = "position: absolute; display: flex; box-sizing: border-box; padding-right: 10px";
    const part = (width: number, name: string): HTMLElement => {
      const element = document.createElement("span");
      element.className = name;
      const inner = document.createElement("span");
      inner.style.cssText = `display: inline-block; width: ${String(width)}px`;
      element.append(inner);
      row.append(element);
      return element;
    };
    const words = part(100, "words");
    words.style.cssText = "min-width: 0; overflow: hidden; white-space: nowrap";
    const ending = part(40, "ending");
    ending.style.flex = "none";
    const hidden = part(60, "hidden");
    hidden.style.position = "absolute";
    const arrow = part(20, "arrow");
    arrow.style.flex = "none";
    document.body.append(row);
    onTestFinished(() => row.remove());
    const read = [180, 160, 152, 148, 120].map(width => {
      row.style.width = `${String(width)}px`;
      return RowWords.areCut(words, "div", ".arrow");
    });

    expect(read).toEqual([false, false, false, true, true]);
  });
});
