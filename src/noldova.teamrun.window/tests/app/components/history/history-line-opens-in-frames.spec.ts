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

describe("HistoryComponent opening a line of many commands", () => {
  const commands = 120;
  const last = "The parser reads each row once.";
  const findings = [last, ...Array.from({ length: 80 }, (_, index) => `Finding ${index} of the check.`)];
  let feed: OtherChatsFeed;
  let paints: HeldPaints;

  const command = (sequence: number): MessageDetail =>
    new MessageDetail(sequence, DetailKind.Command, `> npm test ${sequence}\nPassed.`, { tool: "Bash", toolUseId: `b${sequence}`, title: `Run ${sequence}` },
      SampleData.timestamp);
  const steps = (count: number): readonly MessageDetail[] => Array.from({ length: count }, (_, index) => command(index));
  const line = (): HTMLElement => Required.of(feed.all(".run-toggle").at(-1));
  const rows = (): readonly HTMLElement[] => feed.all(".calls > li");
  const texts = (): readonly string[] => rows().map(t => t.textContent.trim());
  const lastText = (): HTMLElement => Required.of(feed.all(".nol-markdown-view").find(t => t.textContent.trim() === last));
  const inView = (): readonly string[] => {
    const view = Required.of(feed.view.viewport()).getBoundingClientRect();
    return [...feed.all(".run-toggle"), ...rows(), lastText()]
      .filter(t => t.getBoundingClientRect().bottom > view.top && t.getBoundingClientRect().top < view.bottom)
      .map(t => `${feed.view.insideOf(t).toFixed(1)} ${t.getBoundingClientRect().height.toFixed(1)} ${t.textContent.trim()}`);
  };
  const paintAsync = async (): Promise<void> => {
    Required.of(paints.held.shift())();
    await feed.view.settleAsync();
  };
  const pressAsync = async (): Promise<void> => {
    line().click();
    await feed.view.settleAsync();
  };
  const moveByAsync = async (distance: number): Promise<void> => {
    Required.of(feed.view.viewport()).scrollTop += distance;
    await feed.view.settleAsync();
  };
  const read = (): HTMLElement => Required.of(feed.all(".nol-markdown-paragraph").find(t => t.textContent.trim() === findings[40]));
  const readLongTextAsync = async (): Promise<void> => {
    const at = feed.count() - 1;
    await feed.putAsync(at, `m${at - 1}`, [...steps(commands), SampleData.detail(commands, DetailKind.Text, findings.join("\n\n"))], MessageStatus.Completed, 1);
    await feed.scrollByAsync(feed.view.insideOf(line()) - 100);
    await pressAsync();
    await moveByAsync(feed.view.insideOf(read()) - 200);
  };
  const paintAllAsync = async (): Promise<void> => {
    while (paints.held.length > 0)
      await paintAsync();
  };

  beforeEach(async () => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false);
    for (let index = 0; index < 8; index++)
      feed.own(`Message ${index}.\n\nIts second line.`, 0);
    feed.own("Check the parser.", 0);
    feed.replyWith([...steps(commands), SampleData.detail(commands, DetailKind.Text, last)], 1);
    await feed.openAsync();
    await feed.view.settleAsync();
    paints = HeldPaints.of(TestBed.inject(PaintPacerService));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    feed.release();
  });

  it("fills the view first and adds the rest below it, and nothing in view moves or changes", async () => {
    const place = feed.view.insideOf(line());
    await pressAsync();
    const [first, seen] = [rows().length, inView()];
    const looks: (readonly string[])[] = [];
    const places: number[] = [];
    const counts: number[] = [];
    while (paints.held.length > 0) {
      await paintAsync();
      looks.push(inView());
      places.push(Math.round(feed.view.insideOf(line()) - place));
      counts.push(rows().length);
    }

    expect(first).toBe(30);
    expect(counts).toEqual([50, 70, 90, 110, 120]);
    expect(looks).toEqual(counts.map(() => seen));
    expect(places).toEqual(counts.map(() => 0));
    expect(rows().at(-1)?.textContent).toContain(`Run ${commands - 1}`);
  });

  it("ends with the same rows as a list that a chat opens with, which is drawn at once", async () => {
    await pressAsync();
    await paintAllAsync();
    const gradual = texts();
    await feed.reopenAsync();
    await feed.view.settleAsync();

    expect(line().ariaExpanded).toBe("true");
    expect(texts()).toEqual(gradual);
    expect(paints.held).toHaveLength(0);
  });

  it("closes while rows are still missing, and opens again from the first rows", async () => {
    await pressAsync();
    await paintAsync();
    paints.held.splice(0);
    await pressAsync();

    expect(rows()).toHaveLength(0);
    expect(paints.held).toHaveLength(0);

    await pressAsync();

    expect(rows()).toHaveLength(30);
  });

  it("keeps the text after the list in place when the view goes to the chat's end while rows are missing", async () => {
    await pressAsync();
    await moveByAsync(feed.view.insideOf(lastText()) - 200);
    const place = feed.view.insideOf(lastText());
    const places: number[] = [];
    while (paints.held.length > 0) {
      await paintAsync();
      places.push(Math.round(feed.view.insideOf(lastText()) - place));
    }

    expect(places).toEqual([0, 0, 0, 0, 0]);
  });

  it("keeps the text after the list in place when the view stands in it while rows are missing", async () => {
    await readLongTextAsync();
    const place = feed.view.insideOf(read());
    const places: number[] = [];
    while (paints.held.length > 0) {
      await paintAsync();
      places.push(Math.round(feed.view.insideOf(read()) - place));
    }

    expect(Math.round(place)).toBe(200);
    expect(places).toEqual([0, 0, 0, 0, 0]);
  });

  it.each(Resources.viewMoveEvents)("draws the rest at once at the first %s, and nothing in view moves or changes", async type => {
    await pressAsync();
    const seen = inView();
    line().dispatchEvent(new Event(type, { bubbles: true }));
    await feed.view.settleAsync();

    expect(rows()).toHaveLength(commands);
    expect(inView()).toEqual(seen);
    expect(paints.stopped.length).toBeGreaterThan(0);
  });

  it("keeps the text after the list in place when a key draws the rest", async () => {
    await readLongTextAsync();
    const place = feed.view.insideOf(read());
    read().dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    await feed.view.settleAsync();

    expect(rows()).toHaveLength(commands);
    expect(Math.round(place)).toBe(200);
    expect(Math.round(feed.view.insideOf(read()) - place)).toBe(0);
  });

  it("draws every row at once for a jump to a command that is still missing", async () => {
    await pressAsync();
    const at = feed.count() - 1;
    feed.view.store().focusMessage(new MessageFocus("c1", `m${at}`, at, false, commands - 1));
    await feed.view.settleAsync();

    expect(rows()).toHaveLength(commands);
    feed.view.expectInView(feed.view.boxOf(rows().at(-1)));
  });

  it("goes on while the reply still runs, and a new command stands last", async () => {
    const at = feed.count() - 1;
    feed.set(Resources.showLiveStepSetting, false);
    await feed.putAsync(at, `m${at - 1}`, steps(commands), MessageStatus.Running, 1);
    await pressAsync();
    await feed.appendAsync(at, command(commands));
    await paintAllAsync();

    expect(rows().map(t => Number(t.dataset["step"]))).toEqual(Array.from({ length: commands + 1 }, (_, index) => index));
  });
});
