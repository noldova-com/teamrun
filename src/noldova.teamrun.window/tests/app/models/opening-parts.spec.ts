/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ApplicationRef, Injector } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { type MessageBlock, MessageSlot, MessageText } from "@noldova/ui.components.angular";

import { OpeningParts } from "../../../src/app/models/opening-parts";
import { PaintPacerService } from "../../../src/app/services/paint-pacer.service";
import { HeldPaints } from "../../fixtures/held-paints.fixture";
import { Required } from "../../fixtures/required.fixture";

describe("OpeningParts", () => {
  let viewport: HTMLElement;
  let row: HTMLElement;
  let paints: HeldPaints;
  let opening: OpeningParts;

  const slots = (from: number, count: number): readonly MessageBlock[] => Array.from({ length: count }, (_, index) => new MessageSlot(`run-${from + index}`));
  const paint = (): void => Required.of(paints.held.shift())();
  const draw = (blocks: readonly MessageBlock[], height: number): void => {
    const message = document.createElement("nol-message");
    const content = document.createElement("div");
    content.className = "nol-message-content";
    content.append(...opening.drawnOf(blocks).map(() => {
      const part = document.createElement("div");
      part.className = "nol-message-part";
      part.style.height = `${height}px`;
      return part;
    }));
    message.append(content);
    row.replaceChildren(message);
  };

  beforeEach(() => {
    viewport = document.createElement("div");
    viewport.style.cssText = "height: 200px; overflow: auto";
    row = document.createElement("div");
    viewport.append(row);
    document.body.append(viewport);
    const pacer = TestBed.inject(PaintPacerService);
    paints = HeldPaints.of(pacer);
    opening = new OpeningParts(row, pacer, TestBed.inject(Injector));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    viewport.remove();
  });

  it("gives every part of a reply that nobody opens", () => {
    const blocks = slots(0, 100);

    expect(opening.drawnOf(blocks)).toBe(blocks);
    expect(paints.held).toHaveLength(0);
  });

  it("gives the parts that fill the view and those shown before, then more after each paint", () => {
    const [text, hidden, card] = [new MessageText("Done."), new MessageText("Next.", true), new MessageSlot("files")];
    const blocks = [...slots(0, 45), hidden, text, card];
    opening.begin([text, card], viewport, () => blocks);
    const first = opening.drawnOf(blocks);
    paint();
    const second = opening.drawnOf(blocks);
    paint();

    expect(first).toEqual([...slots(0, 10), text, card]);
    expect(second).toEqual([...slots(0, 30), text, card]);
    expect(opening.drawnOf(blocks)).toBe(blocks);
    expect(paints.held).toHaveLength(0);
  });

  it("goes on for the parts that a running reply adds meanwhile", () => {
    let blocks = slots(0, 25);
    opening.begin([], viewport, () => blocks);
    blocks = slots(0, 45);
    paint();

    expect(opening.drawnOf(blocks)).toHaveLength(30);

    paint();

    expect(opening.drawnOf(blocks)).toBe(blocks);
  });

  it("gives every part before the first paint when the first ones end above the view's end", () => {
    const text = new MessageText("Done.");
    const blocks = [...slots(0, 45), text];
    opening.begin([text], viewport, () => blocks);
    draw(blocks, 19);
    TestBed.inject(ApplicationRef).tick();

    expect(opening.drawnOf(blocks)).toBe(blocks);
    expect(paints.stopped).toHaveLength(1);
  });

  it("keeps to the first parts when they reach the view's end", () => {
    const text = new MessageText("Done.");
    const blocks = [...slots(0, 45), text];
    opening.begin([text], viewport, () => blocks);
    draw(blocks, 20);
    TestBed.inject(ApplicationRef).tick();

    expect(opening.drawnOf(blocks)).toHaveLength(11);
    expect(paints.stopped).toHaveLength(0);
  });

  it("gives every part at once when the opening ends early", () => {
    const blocks = slots(0, 45);
    opening.begin([], viewport, () => blocks);
    opening.finish();

    expect(opening.drawnOf(blocks)).toBe(blocks);
    expect(paints.stopped).toHaveLength(1);
  });
});
