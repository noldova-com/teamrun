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
  let held: Element[];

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
    held = [];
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
    opening.begin([text, card], viewport, () => blocks, t => held.push(t));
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
    opening.begin([], viewport, () => blocks, t => held.push(t));
    blocks = slots(0, 45);
    paint();

    expect(opening.drawnOf(blocks)).toHaveLength(30);

    paint();

    expect(opening.drawnOf(blocks)).toBe(blocks);
  });

  it("gives every part before the first paint when the first ones end above the view's end", () => {
    const text = new MessageText("Done.");
    const blocks = [...slots(0, 45), text];
    opening.begin([text], viewport, () => blocks, t => held.push(t));
    draw(blocks, 19);
    TestBed.inject(ApplicationRef).tick();

    expect(opening.drawnOf(blocks)).toBe(blocks);
    expect(paints.stopped).toHaveLength(1);
  });

  it("keeps to the first parts when they reach the view's end", () => {
    const text = new MessageText("Done.");
    const blocks = [...slots(0, 45), text];
    opening.begin([text], viewport, () => blocks, t => held.push(t));
    draw(blocks, 20);
    TestBed.inject(ApplicationRef).tick();

    expect(opening.drawnOf(blocks)).toHaveLength(11);
    expect(paints.stopped).toHaveLength(0);
  });

  it("ends no group on a text that was hidden before, so that it doesn't join the shown one", () => {
    const hidden = (key: number): MessageBlock => new MessageText(`Next ${key}.`, true, String(key));
    const text = new MessageText("Done.");
    const blocks = [...slots(0, 8), hidden(8), hidden(9), ...slots(10, 19), hidden(29), ...slots(30, 9), text];
    opening.begin([text], viewport, () => blocks, t => held.push(t));

    expect(opening.drawnOf(blocks)).toEqual([...slots(0, 8), text]);

    paint();

    expect(opening.drawnOf(blocks)).toEqual([...blocks.slice(0, 29), text]);
  });

  it("holds the first part after the missing ones once it is in view, and nothing while it is below", () => {
    const shown = [new MessageText("Done."), new MessageText("Well done."), new MessageSlot("files")];
    const blocks = [...slots(0, 65), ...shown];
    opening.begin(shown, viewport, () => blocks, t => held.push(t));
    draw([...slots(0, 65), ...shown.slice(1)], 20);
    paint();

    expect(held).toEqual([]);

    draw([...slots(0, 65), ...shown.slice(1)], 20);
    viewport.scrollTop = viewport.scrollHeight;
    paint();

    expect(held).toEqual([row.querySelectorAll(".nol-message-part")[30]]);
  });

  it("gives every part at once when the opening ends early", () => {
    const blocks = slots(0, 45);
    opening.begin([], viewport, () => blocks, t => held.push(t));
    opening.finish();

    expect(opening.drawnOf(blocks)).toBe(blocks);
    expect(paints.stopped).toHaveLength(1);
  });
});
