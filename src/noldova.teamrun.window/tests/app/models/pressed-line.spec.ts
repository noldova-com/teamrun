/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ApplicationRef, Injector, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";

import type { IRowReveal } from "../../../src/app/interfaces/i-row-reveal";
import { PressedLine } from "../../../src/app/models/pressed-line";

describe("PressedLine", () => {
  let viewport: HTMLElement;
  let row: HTMLElement;
  let line: HTMLElement;
  let placed: number[];

  const boxOf = (height: number): HTMLElement => {
    const box = document.createElement("div");
    box.style.height = `${height}px`;
    return box;
  };
  const keep = (find: () => Element | null, change: () => void): void => {
    const rows: IRowReveal = {
      isReaderAtEnd: signal(false), moves: signal(0), revealPart: () => undefined, revealAt: () => undefined, holdPart: () => undefined,
      placeAt: (index, top) => placed.push(index, top)
    };
    new PressedLine(row, viewport, rows, line).keep(3, find, TestBed.inject(Injector));
    change();
    TestBed.inject(ApplicationRef).tick();
  };

  beforeEach(() => {
    placed = [];
    viewport = document.createElement("div");
    row = document.createElement("div");
    line = boxOf(20);
    row.append(line);
    viewport.append(boxOf(30), row);
    document.body.append(viewport);
  });

  afterEach(() => viewport.remove());

  it("places the reply higher by as much as its line moved down", () => {
    keep(() => line, () => row.prepend(boxOf(56)));

    expect(placed).toEqual([3, 30 - 56]);
  });

  it("leaves the reply where it is when its line stayed, or is no longer there", () => {
    keep(() => line, () => row.append(boxOf(56)));
    keep(() => null, () => row.prepend(boxOf(56)));

    expect(placed).toEqual([]);
  });
});
