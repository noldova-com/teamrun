/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";
import { ContentClip, ContentRange, DetailKind, MessageDetail, MessageStatus, MethodName } from "@noldova/teamrun.protocol";
import { ClipboardWriter } from "@noldova/ui.components.angular";
import { ClipboardWriterFixture } from "@noldova/ui.components.angular/testing";
import { userEvent } from "vitest/browser";

import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { PartShifts } from "../../../fixtures/part-shifts.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { VisibleText } from "../../../fixtures/visible-text.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { WatchedPart } from "../../../fixtures/watched-part.fixture";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent with replies joined under one header", () => {
  const texts = ["The build passed.", "Bob fixed the link.", "Nothing is left."] as const;
  const step = new MessageDetail(0, DetailKind.Command, "> npm test\nPassed.", { tool: "Bash", toolUseId: "b1" }, SampleData.timestamp);
  let feed: OtherChatsFeed;

  beforeEach(() => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).own("Check the release.", 0);
  });

  afterEach(() => feed.release());

  const joined = (): OtherChatsFeed => texts.reduce((all, text, index) => all.reply(text, index + 1), feed);
  const rowOf = (messageId: string): HTMLElement => Required.of(feed.all(`[data-message-id=${messageId}]`)[0]);
  const footerOf = (messageId: string): HTMLElement => Required.of(rowOf(messageId).querySelector<HTMLElement>(".nol-message-footer"));
  const copying = (): (string | undefined)[] => feed.all(".nol-message-copy").map(t => t.closest<HTMLElement>("[data-message-id]")?.dataset["messageId"]);
  const places = (): number[] => feed.all(".nol-markdown-paragraph").map(t => t.getBoundingClientRect().top);
  const copiedAsync = async (messageId: string): Promise<readonly string[]> => {
    const writer = TestBed.inject(ClipboardWriter);
    if (!(writer instanceof ClipboardWriterFixture))
      throw new Error("The clipboard is not the fixture's.");
    Required.of(rowOf(messageId).querySelector<HTMLElement>(".nol-message-copy")).click();
    await Wait.until(() => expect(writer.texts).toHaveLength(1));
    return writer.texts;
  };
  const expectShownAsync = (messageId: string, opacity: string): Promise<void> =>
    Wait.until(() => expect(getComputedStyle(footerOf(messageId)).opacity).toBe(opacity));

  it("draws one row of buttons, under the last reply, whose Copy takes every reply's text in order with an empty line between them", async () => {
    await joined().own("Thanks.", 4).reply("You're welcome.", 5).openAsync();

    expect(copying()).toEqual(["m0", "m3", "m4", "m5"]);
    expect(await copiedAsync("m3")).toEqual([texts.join("\n\n")]);
  });

  it("puts the same visible gap between the last line of a reply and the next reply's first as between two paragraphs of one reply", async () => {
    await feed.reply("The build passed.\n\nThe docs are live.", 1).reply("Bob fixed the link.", 2).reply("Nothing is left.", 3).openAsync();
    const edges = feed.all("[data-message-id]:not([data-message-id=m0]) .nol-markdown-paragraph").map(t => VisibleText.edgesOf(t));
    const gaps = edges.slice(1).map((t, index) => t.capitals - Required.of(edges[index]).baseline);

    expect(gaps).toHaveLength(3);
    for (const gap of gaps) {
      expect(gap).toBeGreaterThan(17);
      expect(gap).toBeLessThan(19);
    }
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(1);
  });

  it("starts a new row of buttons at a reply that failed, whose header the next reply shares, and at one ten minutes on", async () => {
    await feed.reply(texts[0], 1).replyWith([SampleData.detail(0, DetailKind.Text, "It broke.")], 2, MessageStatus.Failed).reply(texts[1], 3).reply(texts[2], 20)
      .openAsync();

    expect(copying()).toEqual(["m0", "m1", "m3", "m4"]);
    expect(await copiedAsync("m3")).toEqual([`It broke.\n\n${texts[1]}`]);
  });

  it("keeps a row of buttons for the reply above a line from another chat", async () => {
    await feed.reply(texts[0], 1).from("Bob", "Is it out?", 2).reply(texts[1], 3).openAsync();
    const own = copying();
    const line = Required.of(feed.all(".sent-toggle")[0]);

    expect(own).toEqual(["m0", "m1", "m3"]);
    expect(footerOf("m1").getBoundingClientRect().bottom).toBeLessThanOrEqual(line.getBoundingClientRect().top + 0.5);
  });

  it("reads the rest of a joined reply's long text before Copy takes all the replies' texts", async () => {
    feed.context.answer(MethodName.MessageContentRead, () => new ContentRange("The build passed on all systems.", 32, true).toJson());
    const clipped = new MessageDetail(0, DetailKind.Text, "The build", null, SampleData.timestamp, null, [new ContentClip(ContentClip.pathOf(["text"]), 32)]);
    await feed.replyWith([clipped], 1).reply(texts[1], 2).openAsync();

    expect(await copiedAsync("m2")).toEqual([`The build passed on all systems.\n\n${texts[1]}`]);
  });

  it("shows the one row of buttons while the pointer is over any of the replies, hides it when the pointer leaves, and moves no text", async () => {
    await joined().own("Thanks.", 4).openAsync();
    const rested = places();
    await userEvent.hover(Required.of(rowOf("m4").querySelector(".nol-markdown-paragraph")));
    await expectShownAsync("m3", "0");

    for (const id of ["m1", "m2", "m3"]) {
      await userEvent.hover(Required.of(rowOf(id).querySelector(".nol-markdown-paragraph")));
      await expectShownAsync("m3", "1");
      expect(places()).toEqual(rested);
    }
    await userEvent.hover(Required.of(rowOf("m4").querySelector(".nol-markdown-paragraph")));

    await expectShownAsync("m3", "0");
  });

  it("shows the one row of buttons while the keyboard is in any of the replies, and reaches its Copy from there", async () => {
    await feed.replyWithStep(texts[0], 1).reply(texts[1], 2).own("Thanks.", 3).openAsync();
    await userEvent.hover(Required.of(rowOf("m3").querySelector(".nol-markdown-paragraph")));
    await expectShownAsync("m2", "0");

    Required.of(rowOf("m1").querySelector<HTMLElement>(".run-toggle")).focus();
    await expectShownAsync("m2", "1");
    await userEvent.tab();
    const reached = rowOf("m2").contains(document.activeElement);
    Required.of(document.activeElement instanceof HTMLElement ? document.activeElement : null).blur();

    expect(reached).toBe(true);
    await expectShownAsync("m2", "0");
  });

  it("keeps the one row of buttons in sight with the footer shown Always", async () => {
    await joined().set(Resources.messageFooterSetting, Resources.messageFooterAlways).openAsync();

    await expectShownAsync("m3", "1");
    expect(feed.all(".nol-message-footer .nol-message-copy").map(t => t.closest<HTMLElement>("[data-message-id]")?.dataset["messageId"])).toEqual(["m0", "m3"]);
  });

  it("opens the replies' totals from the one Show stats, with a line for each reply under them", async () => {
    await joined().openAsync();
    Required.of(footerOf("m3").querySelector<HTMLElement>(".stats-button")).click();

    await Wait.until(() => expect(document.querySelector("nol-teamrun-reply-stats .stats-replies-title")?.textContent).toBe("3 replies"));
    expect(document.querySelectorAll("nol-teamrun-reply-stats .stats-replies .stats-row")).toHaveLength(3);
  });

  it("shows no Copy or Show stats and moves no text above while a joined reply is written, and puts the one row under it once it ends", async () => {
    await feed.reply(texts[0], 1).reply(texts[1], 2).openAsync();
    const parts = ["m1", "m2"].map(id => new WatchedPart(id, () => rowOf(id).querySelector(".nol-markdown-paragraph")));
    const said = [step, SampleData.detail(1, DetailKind.Text, texts[2])];
    const shifts: (readonly string[])[] = [];
    const buttons: (string | undefined)[][] = [];
    for (const [details, status] of [[[], MessageStatus.Pending], [[], MessageStatus.Running], [[step], MessageStatus.Running], [said, MessageStatus.Running], [said, MessageStatus.Completed]] as const) {
      shifts.push(await PartShifts.duringAsync(feed.view, parts, () => feed.putAsync(3, "m0", details, status, 3)));
      buttons.push([...copying(), ...feed.all(".stats-button").map(() => "stats")]);
    }

    expect(shifts).toEqual(Array.from({ length: 5 }, () => ["m1 0 px", "m2 0 px"]));
    expect(buttons).toEqual([["m0"], ["m0"], ["m0"], ["m0"], ["m0", "m3", "stats"]]);
  });
});
