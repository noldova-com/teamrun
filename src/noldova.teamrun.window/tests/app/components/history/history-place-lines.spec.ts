/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { WorkingGroup } from "../../../fixtures/working-group.fixture";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent's lines that mark a place between messages of other chats", () => {
  const marks = "nol-teamrun-session-reset-line, nol-teamrun-member-settings-line, nol-teamrun-session-compacted-line";
  const tags: ReadonlyMap<string, string> = new Map([["sessionReset", "session-reset-line"], ["memberSettings", "member-settings-line"],
    ["sessionCompacted", "session-compacted-line"]]);
  const before = "2 messages from Bob, Alice · 12:01–12:02 PM";
  const wakeNote = new MessageDetail(0, DetailKind.Note, "Started when a background task ended.", { source: "wake" }, SampleData.timestamp);
  const compactedNote = new MessageDetail(0, DetailKind.Note, "Noted.", { source: "sessionCompacted", teammateName: "Lead", summary: "What was said." },
    SampleData.timestamp);
  let feed: OtherChatsFeed;

  const markOf = (): HTMLElement => Required.of(feed.all(marks)[0]);
  const shownRows = (): readonly string[] => feed.all(`nol-teamrun-work-line, nol-teamrun-history-message, ${marks}`)
    .toSorted((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top).map(t => t.tagName.toLowerCase().replace("nol-teamrun-", ""));
  const markPlace = (): number => markOf().getBoundingClientRect().top - Required.of(feed.all("nol-teamrun-work-line")[0]).getBoundingClientRect().top;
  const startFeed = (isLastTextOnly: boolean): OtherChatsFeed => new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."])
    .set(Resources.showLastTextOnlySetting, isLastTextOnly);

  afterEach(() => feed.release());

  it.each([...tags.keys()].flatMap(source => [true, false].map(isLastTextOnly => ({ source, isLastTextOnly }))))(
    "keeps a $source line between two lines of messages, also once they open and the chat opens again, with only the last text shown $isLastTextOnly",
    async ({ source, isLastTextOnly }) => {
      const tag = Required.of(tags.get(source));
      const after = "2 messages from Bob, Alice · 12:04–12:05 PM";
      feed = startFeed(isLastTextOnly).from("Bob", "One.", 1).reply(".", 1).from("Alice", "Two.", 2).reply(".", 2).noted(source, "Noted.", 3)
        .from("Bob", "Three.", 4).reply(".", 4).from("Alice", "Four.", 5).reply(".", 5);
      await feed.openAsync();
      const closed = [feed.lines(), shownRows()];
      await feed.clickAsync(".work-open", 1);
      await feed.clickAsync(".work-open", 0);
      const opened = [feed.lines(), shownRows()];
      await feed.reopenAsync();

      expect(closed).toEqual([[before, after], ["work-line", tag, "work-line"]]);
      expect(opened).toEqual([[before, "12:01 PM | From Bob · One.", "12:02 PM | From Alice · Two.", after, "12:04 PM | From Bob · Three.",
        "12:05 PM | From Alice · Four."], ["work-line", tag, "work-line"]]);
      expect(shownRows()).toEqual(["work-line", tag, "work-line"]);
    });

  it.each([true, false])("keeps the line of a session another chat's /compact compacted, with only the last text shown %s", async isLastTextOnly => {
    const asked = "3 messages from Bob, Alice · 12:01–12:03 PM";
    const after = "2 messages from Bob, Alice · 12:04–12:05 PM";
    feed = startFeed(isLastTextOnly).from("Bob", "One.", 1).reply(".", 1).from("Alice", "Two.", 2).reply(".", 2).from("Bob", "/compact", 3)
      .replyWith([compactedNote], 3).from("Bob", "Three.", 4).reply(".", 4).from("Alice", "Four.", 5).reply(".", 5);
    await feed.openAsync();
    const closed = [feed.lines(), shownRows()];
    await feed.reopenAsync();

    expect(closed).toEqual([[asked, after], ["work-line", "session-compacted-line", "work-line"]]);
    expect(shownRows()).toEqual(["work-line", "session-compacted-line", "work-line"]);
  });

  it("keeps the line of a session the person's own /compact compacted apart from the messages of other chats that came before it ended", async () => {
    feed = startFeed(true).own("/compact", 0).from("Bob", "One.", 1).reply(".", 1);
    await feed.openAsync();
    await feed.putAsync(3, "m0", [compactedNote], MessageStatus.Completed, 2);

    expect(shownRows()).toEqual(["history-message", "work-line", "session-compacted-line"]);
  });

  it.each([true, false])("shows the messages of other chats after the person's own /compact, with only the last text shown %s", async isLastTextOnly => {
    feed = startFeed(isLastTextOnly).own("Hi.", 0).reply("Hello.", 0).own("/compact", 1).replyWith([compactedNote], 1).from("Bob", "One.", 2).reply(".", 2);
    await feed.openAsync();

    expect(shownRows()).toEqual(["history-message", "history-message", "history-message", "session-compacted-line", "work-line"]);
  });

  it("says whose session was reset, by whom and when, and stays in its place while a message comes and its reply runs and ends", async () => {
    feed = startFeed(true).from("Bob", "One.", 1).reply(".", 1).from("Alice", "Two.", 2).reply(".", 2)
      .noted("sessionReset", "Context reset for Lead.", 3, { teammateId: "lead", teammateName: "Lead", byTeammateId: null, byName: null });
    await feed.openAsync();
    const [text, place] = [markOf().textContent.trim(), markPlace()];
    const seen: (readonly string[])[] = [];
    const placed: number[] = [];
    const look = (): void => {
      seen.push([markOf().textContent.trim(), ...shownRows()]);
      placed.push(markPlace());
    };
    feed.from("Bob", "Three.", 4);
    await feed.receiveAsync();
    look();
    await feed.putAsync(6, "m5", [], MessageStatus.Running, 4);
    look();
    await feed.putAsync(6, "m5", [WorkingGroup.testing], MessageStatus.Running, 4);
    look();
    await feed.putAsync(6, "m5", [SampleData.detail(0, DetailKind.Text, ".")], MessageStatus.Completed, 4);
    look();

    expect(text).toBe("Lead's context reset by you · 12:03 PM");
    expect(seen).toEqual(Array.from({ length: 4 }, () => [text, "work-line", "session-reset-line", "work-line"]));
    placed.forEach(t => AppearanceFixture.expectPixels(t, place));
  });

  it("shows a reply that starts on its own after a reset under it from its first moment, never on the reply above", async () => {
    feed = startFeed(false).own("Go.", 0).reply("Started.", 0).noted("sessionReset", "Context reset for Lead.", 1, { teammateName: "Lead" });
    await feed.openAsync();
    await feed.putAsync(3, "m1", [wakeNote], MessageStatus.Running, 2);
    const started = shownRows();
    await feed.putAsync(3, "m1", [wakeNote, new MessageDetail(1, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b1" }, SampleData.timestamp)],
      MessageStatus.Running, 2);

    expect(started).toEqual(["history-message", "history-message", "session-reset-line", "work-line"]);
    expect(shownRows()).toEqual(started);
  });
});
