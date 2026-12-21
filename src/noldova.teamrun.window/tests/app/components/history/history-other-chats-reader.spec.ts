/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ChatSearchHit, MessageStatus } from "@noldova/teamrun.protocol";

import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent keeping a reader's place among messages from other chats", () => {
  const long = "A long message. ".repeat(800);
  const time = "nol-teamrun-work-line .work-time";
  const head = "nol-teamrun-work-line .work-open";
  const entry = "nol-teamrun-work-line button.work-row";
  const said = ".work-body .nol-markdown-view";
  let feed: OtherChatsFeed;

  afterEach(() => feed.release());

  it.each([["", long], [" whose only bold word is above the view", `**Note.** ${long}`]])("keeps the words of an open message%s where they were when the next message joins its line",
    async (_, words) => {
      feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).own("Before. ".repeat(400), 0).reply("Yes.", 0).from("Bob", words, 1);
      await feed.openAsync();
      await feed.clickAsync(head);
      await feed.clickAsync(entry);
      await Wait.until(() => expect(feed.all(said)).toHaveLength(1), MarkdownWait.coldImport);
      await feed.readAsync(said, 0, 300);
      const before = feed.placeOf(said);
      feed.from("Alice", "Second.", 2);
      await feed.receiveAsync();

      expect(before).toBeLessThan(-200);
      expect([feed.all(head).length, feed.lines()[0]]).toEqual([1, "2 messages from Bob, Alice · 12:01–12:02 PM"]);
      expect(Math.abs(feed.placeOf(said) - before)).toBeLessThan(1);
    });

  it.each([["before", 0], ["after", 1]])("keeps the words of the open message %s a running reply of an open group where they were when it finishes empty", async (_, index) => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).own("Before. ".repeat(400), 0).reply("Yes.", 0).from("Bob", long, 1)
      .replyWith([], 1, MessageStatus.Running).from("Alice", long, 2);
    await feed.openAsync();
    await feed.clickAsync(head);
    await feed.clickAsync(entry, index);
    await Wait.until(() => expect(feed.all(said)).toHaveLength(1), MarkdownWait.coldImport);
    await feed.readAsync(said, 0, 300);
    const before = feed.placeOf(said);
    await feed.finishAsync("m3", "");

    expect(before).toBeLessThan(-200);
    expect([feed.all(head).length, feed.all(".empty-reply").length]).toEqual([1, 1]);
    expect(Math.abs(feed.placeOf(said) - before)).toBeLessThan(1);
  });

  it("keeps the words of an open message where they were when an earlier page joins its messages in one line", async () => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).holdEarlier();
    for (let index = 0; index < 49; index++)
      feed.own("Before.", 0);
    feed.from("Bob", "First.", 1).from("Alice", long, 2);
    for (let index = 0; index < 49; index++)
      feed.own("After.", 4);
    await feed.openAsync();
    await feed.showAsync(50, "a long message");
    await Wait.until(() => expect([feed.all(entry).length, feed.all(said).length]).toEqual([1, 1]), MarkdownWait.coldImport);
    await feed.readAsync(said, 0, 300);
    const before = feed.placeOf(said);
    const alone = feed.lines()[0];
    await feed.readEarlierAsync();
    await Wait.until(() => expect(feed.lines()[0]).toBe("2 messages from Bob, Alice · 12:01–12:02 PM"));

    expect(before).toBeLessThan(-200);
    expect(alone).toBe("1 message from Alice · 12:02 PM");
    expect(Math.abs(feed.placeOf(said) - before)).toBeLessThan(1);
  });

  it("keeps the first loaded message where it was when the earlier page lands while a fast scroll has taken the view above every loaded message", async () => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).holdEarlier();
    for (let index = 0; index < 120; index++)
      feed.own(`Question ${String(index)}?`, index % 60).reply(`Answer ${String(index)}.\n\nA second paragraph for ${String(index)}.`, index % 60);
    feed.view.element().style.height = "600px";
    await feed.openAsync();
    await feed.wheelAsync(-3000);
    for (let step = 0; step < 20 && !(feed.topOf("m190") >= 455); step++)
      await feed.wheelAsync(-150);
    await feed.wheelAsync(feed.topOf("m190") - 605);
    const first = feed.messageIds()[0];
    const before = Math.round(feed.topOf("m190"));
    await feed.readEarlierAsync();
    const landed = feed.messageIds().indexOf("m190");

    expect([first, before, landed > 0, Math.round(feed.topOf("m190"))]).toEqual(["m190", 605, true, 605]);
  });

  it("keeps the words of a long answer, under its name, where they were when an earlier page arrives above its line, also while a search hit's flash still runs",
    async () => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).holdEarlier();
    for (let index = 0; index < 48; index++)
      feed.own("Before.", 0);
    feed.from("Bob", "First?", 1).reply("Yes.", 1).from("Alice", "Second?", 2).reply(long, 2);
    for (let index = 0; index < 48; index++)
      feed.own("After.", 4);
    await feed.openAsync();
    await feed.showAsync(51, "a long message");
    await Wait.until(() => expect(feed.all("[data-message-id=m51] .nol-message-author")).toHaveLength(1), MarkdownWait.coldImport);
    await Wait.until(() => expect(feed.view.flashing()).toHaveLength(1));
    await feed.scrollToAsync("m51", 300);
    const before = feed.textTopOf("m51");
    const flashed = feed.view.flashing().length;
    await feed.readEarlierAsync();
    await Wait.until(() => expect(feed.lines()).toEqual(["1 message from Bob · 12:01 PM", "1 message from Alice · 12:02 PM"]));

    expect(before).toBeLessThan(-200);
    expect([flashed, feed.all("[data-message-id=m51] .nol-message-author").length]).toEqual([1, 1]);
    expect(Math.abs(feed.textTopOf("m51") - before)).toBeLessThan(1);
  });

  it("keeps the first drawn message where it was when a setting changes while the page above it still loads", async () => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).holdEarlier();
    for (let index = 0; index < 50; index++)
      feed.own("Before.", 0);
    feed.own("First.", 1).from("Bob", "Second.", 2).from("Alice", "Third.", 2);
    for (let index = 0; index < 47; index++)
      feed.own("After.", 4);
    await feed.openAsync();
    await feed.showAsync(50, "first");
    await feed.scrollToAsync("m50", -100);
    const before = feed.topOf("m50");
    const drawn = feed.outline();
    await feed.changeAsync(Resources.otherChatMessagesSetting, "Open");

    expect(before).toBeGreaterThan(50);
    expect(feed.outline()).not.toEqual(drawn);
    expect(Math.abs(feed.topOf("m50") - before)).toBeLessThan(1);
  });

  it("shows the answer under a message whose text a setting folds while it fills the view", async () => {
    feed = new OtherChatsFeed()
      .set(Resources.showLastTextOnlySetting, false)
      .set(Resources.otherChatMessagesSetting, "Open").own("Before. ".repeat(400), 0).reply("Yes.", 0)
      .from("Bob", long, 1).reply(long, 1);
    await feed.openAsync();
    await feed.showAsync(2, "a long message");
    await Wait.until(() => expect(feed.all(entry)).toHaveLength(1), MarkdownWait.coldImport);
    await feed.clickAsync(entry);
    await Wait.until(() => expect(feed.all(said)).toHaveLength(1), MarkdownWait.coldImport);
    await feed.readAsync(said, 0, 300);
    await feed.changeAsync(Resources.otherChatMessagesSetting, "Folded");

    expect(feed.all(said)).toHaveLength(0);
    expect(feed.topOf("m3")).toBeLessThan(600);
  });

  it("brings a search hit in a page still loading to the jump mark's room under the top, and keeps it there when a message joins a group", async () => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).holdEarlier();
    for (let index = 0; index < 48; index++)
      feed.own(`Before ${index}.`, 0);
    feed.from("Bob", "First.", 1).from("Alice", "Second.", 1);
    for (let index = 0; index < 50; index++)
      feed.own("After.", 4);
    feed.from("Bob", "Third.", 5);
    await feed.openAsync();
    const showing = feed.view.store().showMessage(new ChatSearchHit("c1", "p1", "Chat", "m20", "Before 20.", feed.messageAt(20).createdAt, 20), "before 20");
    await feed.readEarlierAsync();
    await showing;
    await Wait.until(() => expect(Math.abs(feed.topOf("m20") - Resources.jumpMarkRoom)).toBeLessThan(1));
    feed.from("Alice", "Fourth.", 6);
    await feed.receiveAsync();

    expect(Math.abs(feed.topOf("m20") - Resources.jumpMarkRoom)).toBeLessThan(1);
  });

  it.each([["opened by a click", "Folded"], ["open by the setting", "Open"]])("keeps a line %s open when a text newly listed as empty joins it to a line closed by hand",
    async (_, setting) => {
      feed = new OtherChatsFeed()
        .set(Resources.showLastTextOnlySetting, false)
        .set(Resources.otherChatMessagesSetting, setting).from("Bob", "First.", 1).from("Alice", "Second.", 1);
      await feed.openAsync();
      const clicks = setting === "Open" ? 1 : 2;
      for (let click = 0; click < clicks; click++)
        await feed.clickAsync(head);
      feed.reply("ok", 1);
      await feed.receiveAsync();
      feed.from("Carol", "Third.", 2);
      await feed.receiveAsync();
      if (setting === "Folded")
        await feed.clickAsync(head, 1);
      await Wait.until(() => expect(feed.lines().at(-1)).toBe("12:02 PM | From Carol · Third."), MarkdownWait.coldImport);
      await feed.changeAsync(Resources.emptyRepliesSetting, ["ok"]);

      expect([feed.rows(), feed.lines()]).toEqual([["3 messages from Bob, Alice, Carol | 12:01–12:02 PM | check"],
        ["3 messages from Bob, Alice, Carol · 12:01–12:02 PM",
        "12:01 PM | From Bob · First.", "12:01 PM | From Alice · Second.", "12:01 PM | Lead · Empty reply", "12:02 PM | From Carol · Third."]]);
    });

  it.each(["Folded", "Open"])("keeps a group closed by hand closed as a reply to it runs and ends empty and the next message joins, with the setting %s", async setting => {
    feed = new OtherChatsFeed()
      .set(Resources.showLastTextOnlySetting, false)
      .set(Resources.otherChatMessagesSetting, setting).from("Bob", "First.", 1).from("Alice", "Second.", 1);
    await feed.openAsync();
    const clicks = setting === "Open" ? 1 : 2;
    for (let click = 0; click < clicks; click++)
      await feed.clickAsync(head);
    const shown: (readonly string[])[] = [];
    feed.replyWith([], 1, MessageStatus.Running);
    await feed.receiveAsync();
    shown.push(feed.lines());
    feed.from("Carol", "Third.", 2);
    await feed.receiveAsync();
    shown.push(feed.lines());
    await feed.finishAsync("m2", "");

    expect([...shown, feed.rows()]).toEqual([["2 messages from Bob, Alice · working for 1s · 12:01 PM"],
      ["3 messages from Bob, Alice, Carol · working for 1s · 12:01–12:02 PM"],
      ["3 messages from Bob, Alice, Carol | 12:01–12:02 PM | check"]]);
    await feed.clickAsync(head);
    expect([feed.all(".empty-reply").length, feed.lines().length]).toEqual([1, 5]);
  });

  it("keeps a line open when the text of its reply is listed as empty, after it was closed and opened again", async () => {
    feed = new OtherChatsFeed()
      .set(Resources.showLastTextOnlySetting, false)
      .set(Resources.otherChatMessagesSetting, "Open").from("Bob", "First.", 1).from("Alice", "Second.", 1).reply("ok", 1);
    const open = ["2 messages from Bob, Alice · 12:01 PM", "12:01 PM | From Bob · First.", "12:01 PM | From Alice · Second."];
    await feed.openAsync();
    await Wait.until(() => expect([feed.lines(), feed.rows()]).toEqual([open, ["2 messages from Bob, Alice | 12:01 PM", "Lead | 12:01 PM | ok"]]),
      MarkdownWait.coldImport);
    await feed.clickAsync(head);
    const closed = feed.lines();
    await feed.clickAsync(head);
    await feed.changeAsync(Resources.emptyRepliesSetting, ["ok"]);

    expect(closed).toEqual(["2 messages from Bob, Alice · 12:01 PM"]);
    expect([feed.lines(), feed.rows()]).toEqual([[...open, "12:01 PM | Lead · Empty reply"], ["2 messages from Bob, Alice | 12:01 PM | check"]]);
  });

  it("keeps the times and checks of the lines below where they are when a line opens to longer names", async () => {
    feed = new OtherChatsFeed()
      .set(Resources.showLastTextOnlySetting, false)
      .from("Bartholomew of the second platform team", "First.", 1).from("Alice", "Second?", 1).reply("Yes.", 1)
      .from("Bob", "Third.", 2).reply("", 2);
    await feed.openAsync();
    const before = [feed.lastLeftOf(time), feed.lastLeftOf(".empty-reply")];
    await feed.clickAsync(head);

    expect(feed.lines()).toHaveLength(4);
    expect([feed.lastLeftOf(time), feed.lastLeftOf(".empty-reply")]).toEqual(before);
  });
});
