/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";
import "@noldova/context.core";
import { DetailKind, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { MessageFocus } from "../../../../src/app/models/message-focus";
import { PaintPacerService } from "../../../../src/app/services/paint-pacer.service";
import { Resources } from "../../../../src/resources";
import { HeldPaints } from "../../../fixtures/held-paints.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";

describe("HistoryComponent opening a long reply", () => {
  const runs = 60;
  const toggle = ".activity-toggle";
  const part = ".nol-message-part";
  const last = "The parser reads each row once.";
  let feed: OtherChatsFeed;
  let paints: HeldPaints;

  const command = (sequence: number): MessageDetail =>
    new MessageDetail(sequence, DetailKind.Command, `> npm test ${sequence}\nPassed.`, { tool: "Bash", toolUseId: `b${sequence}`, title: `Run ${sequence}` },
      SampleData.timestamp);
  const steps = (count: number): readonly MessageDetail[] => Array.from({ length: count }, (_, index) =>
    [SampleData.detail(index * 2, DetailKind.Text, `Part ${index} is next.`), command(index * 2 + 1)]).flat();
  const button = (): HTMLElement => Required.of(feed.all(toggle).at(-1));
  const parts = (): readonly HTMLElement[] => [...Required.of(button().closest(Resources.listRowSelector)).querySelectorAll<HTMLElement>(part)];
  const texts = (): readonly string[] => parts().map(t => t.textContent.trim());
  const lastText = (): HTMLElement => Required.of(feed.all(".nol-markdown-view").find(t => t.textContent.trim() === last));
  const inView = (): readonly string[] => {
    const view = Required.of(feed.view.viewport()).getBoundingClientRect();
    return feed.all(part).filter(t => t.getBoundingClientRect().bottom > view.top && t.getBoundingClientRect().top < view.bottom)
      .map(t => `${feed.view.insideOf(t).toFixed(1)} ${t.getBoundingClientRect().height.toFixed(1)} ${t.textContent.trim()}`);
  };
  const paintAsync = async (): Promise<void> => {
    Required.of(paints.held.shift())();
    await feed.view.settleAsync();
  };
  const pressAsync = async (): Promise<void> => {
    button().click();
    await feed.view.settleAsync();
  };
  const paintAllAsync = async (): Promise<void> => {
    while (paints.held.length > 0)
      await paintAsync();
  };

  beforeEach(async () => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, true);
    for (let index = 0; index < 8; index++)
      feed.own(`Message ${index}.\n\nIts second line.`, 0);
    feed.own("Check the parser.", 0);
    feed.replyWith([...steps(runs), SampleData.detail(runs * 2, DetailKind.Text, last)], 1);
    await feed.openAsync();
    await feed.view.settleAsync();
    paints = HeldPaints.of(TestBed.inject(PaintPacerService));
  });

  afterEach(() => {
    getSelection()?.removeAllRanges();
    vi.restoreAllMocks();
    feed.release();
  });

  it("fills the view first and adds the rest below it, and nothing in view moves or changes", async () => {
    const [place, text] = [feed.view.insideOf(button()), lastText()];
    const closed = parts().length;
    await pressAsync();
    const [first, seen] = [parts().length, inView()];
    const looks: (readonly string[])[] = [];
    const places: number[] = [];
    const counts: number[] = [];
    const kept: boolean[] = [];
    while (paints.held.length > 0) {
      await paintAsync();
      looks.push(inView());
      places.push(Math.round(feed.view.insideOf(button()) - place));
      counts.push(parts().length);
      kept.push(lastText() === text);
    }

    expect(first).toBe(30 + closed);
    expect(counts).toEqual([50, 70, 90, 110, 120].map(t => t + closed));
    expect(looks).toEqual(counts.map(() => seen));
    expect(places).toEqual(counts.map(() => 0));
    expect(kept).toEqual(counts.map(() => true));
  });

  it("ends with the same parts in the same order as a reply drawn at once", async () => {
    await pressAsync();
    await paintAllAsync();
    const gradual = texts();
    await feed.reopenAsync();
    await feed.view.settleAsync();

    expect(button().ariaExpanded).toBe("true");
    expect(texts()).toEqual(gradual);
  });

  it("closes while the rest is still missing, and opens again from the first parts", async () => {
    const closed = texts();
    await pressAsync();
    await paintAsync();
    paints.held.splice(0);
    await pressAsync();

    expect(texts()).toEqual(closed);
    expect(paints.held).toHaveLength(0);

    await pressAsync();

    expect(parts()).toHaveLength(30 + closed.length);
  });

  it("keeps the last text in place when the reader goes to the chat's end while the rest is missing", async () => {
    await pressAsync();
    await feed.scrollToEndAsync();
    const place = feed.view.insideOf(lastText());
    const places: number[] = [];
    while (paints.held.length > 0) {
      await paintAsync();
      places.push(Math.round(feed.view.insideOf(lastText()) - place));
    }

    expect(places).toEqual([0, 0, 0, 0, 0]);
  });

  it("keeps the last text and a selection in it where the view's height lets a group end on a text", async () => {
    feed.view.element().style.height = `${Required.of(feed.view.viewport()).clientHeight - Resources.lowestPartHeight}px`;
    await feed.view.settleAsync();
    const text = lastText();
    const closed = parts().length;
    const selection = Required.of(getSelection());
    selection.selectAllChildren(text);
    await pressAsync();
    const counts = [parts().length - closed];
    const kept = [lastText() === text];
    const selected = [selection.toString().trim()];
    while (paints.held.length > 0) {
      await paintAsync();
      counts.push(parts().length - closed);
      kept.push(lastText() === text);
      selected.push(selection.toString().trim());
    }

    expect(counts).toEqual([28, 48, 68, 88, 108, 120]);
    expect(kept).toEqual(counts.map(() => true));
    expect(selected).toEqual(counts.map(() => last));
  });

  it("keeps what is read in place when the reader goes on to the middle of a long last text while the rest above it is missing", async () => {
    const at = feed.count() - 1;
    const long = Array.from({ length: 80 }, (_, index) => `Finding ${index} of the check.`);
    await feed.putAsync(at, `m${at - 1}`, [...steps(runs), SampleData.detail(runs * 2, DetailKind.Text, long.join("\n\n"))], MessageStatus.Completed, 1);
    const read = (): HTMLElement => Required.of(feed.all(".nol-markdown-paragraph").find(t => t.textContent.trim() === long[40]));
    await feed.scrollByAsync(feed.view.insideOf(button()) - 100);
    await pressAsync();
    const first = parts().length;
    await feed.scrollToEndAsync();
    await feed.scrollByAsync(feed.view.insideOf(read()) - 200);
    const place = feed.view.insideOf(read());
    const places: number[] = [];
    while (paints.held.length > 0) {
      await paintAsync();
      places.push(Math.round(feed.view.insideOf(read()) - place));
    }

    expect(Math.round(place)).toBe(200);
    expect(feed.view.fromEnd()).toBeGreaterThan(200);
    expect(parts().length - first).toBe(90);
    expect(places).toEqual([0, 0, 0, 0, 0]);
  });

  it("draws every part at once for a jump to a step that is still missing", async () => {
    await pressAsync();
    const before = parts().length;
    const [at, wanted] = [feed.count() - 1, runs * 2 - 1];
    feed.view.store().focusMessage(new MessageFocus("c1", `m${at}`, at, false, wanted));
    await feed.view.settleAsync();
    const step = parts().find(t => !Object.isNull(t.querySelector(`[data-step="${wanted}"]`)));

    expect(parts().length).toBeGreaterThan(before + 40);
    feed.view.expectInView(feed.view.boxOf(step));
  });

  it("goes on while the reply still runs, and a new step stands in its order", async () => {
    const at = feed.count() - 1;
    const running = [...steps(runs), SampleData.detail(runs * 2, DetailKind.Text, "The last part is next.")];
    await feed.putAsync(at, `m${at - 1}`, running, MessageStatus.Running, 1);
    await pressAsync();
    await feed.appendAsync(at, command(runs * 2 + 1));
    await paintAllAsync();
    const drawn = texts();

    expect(drawn.findIndex(t => t.includes("Part 59 is next."))).toBeGreaterThan(drawn.findIndex(t => t.includes("Part 58 is next.")));
    expect(drawn.filter(t => /^Part \d+ is next\.$/.test(t))).toHaveLength(runs);
  });
});
