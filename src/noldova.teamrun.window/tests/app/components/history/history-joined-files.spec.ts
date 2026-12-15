/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ContentRange, ErrorCode, FileChangeSummary, MessageContentReadParams, MessageStatus, MethodName } from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { Resources } from "../../../../src/resources";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { JoinedFiles } from "../../../fixtures/joined-files.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { PartShifts } from "../../../fixtures/part-shifts.fixture";
import { RefusedError } from "../../../fixtures/refused-error.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { WatchedPart } from "../../../fixtures/watched-part.fixture";

describe("HistoryComponent with the edited files of replies joined under one header", () => {
  const first = JoinedFiles.edit("a.ts", "@@ -1 +1,2 @@\n-one\n+two\n+three\n");
  const second = JoinedFiles.edit("a.ts", "@@ -2 +2 @@\n-three\n+four\n");
  const added = JoinedFiles.edit("b.ts", "new\n", "add", 1);
  let feed: OtherChatsFeed;
  let joined: JoinedFiles;

  beforeEach(() => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).own("Check the release.", 0);
    joined = new JoinedFiles(feed);
  });

  afterEach(() => feed.release());

  it("shows one card, under the last of the replies, that lists each file once with its counts added up", async () => {
    joined.reply("I fixed the link.", 1, first).reply("I checked it.", 2).reply("I added a test.", 3, second, added);
    await feed.openAsync();
    const folded = joined.files.length;

    await joined.openListAsync();

    expect([joined.owners, joined.summaries, folded]).toEqual([["m3"], ["Added 1 file, edited 1 file +4 -2"], 0]);
    expect(joined.files).toEqual(["a.ts Edited +3 -2", "b.ts Added +1 -0"]);
  });

  it("shows the card under the last reply also when that one edited nothing, and with Show only a reply's last text on", async () => {
    joined.reply("I fixed the link.", 1, first).reply("Nothing is left.", 2);
    await feed.openAsync();
    const open = [joined.owners, joined.summaries];

    await feed.changeAsync(Resources.showLastTextOnlySetting, true);

    expect([open, [joined.owners, joined.summaries]]).toEqual([[["m2"], ["Edited 1 file +2 -1"]], [["m2"], ["Edited 1 file +2 -1"]]]);
  });

  it.each([1, 3])("keeps the gap between two texts from the last text to the card, and from the card to the footer, with %i replies", async count => {
    for (let minute = 1; minute <= count; minute++)
      joined.reply("I fixed the link.", minute, first);
    await feed.openAsync();
    const open = joined.gaps;
    await feed.changeAsync(Resources.showLastTextOnlySetting, true);
    const lastTextOnly = joined.gaps;

    for (const gaps of [open, lastTextOnly]) {
      expect(gaps.expected).toBeGreaterThan(AppearanceFixture.measureLook("message-block-gap"));
      AppearanceFixture.expectPixels(gaps.text, gaps.expected);
      AppearanceFixture.expectPixels(gaps.footer, gaps.expected);
    }
  });

  it("keeps that gap under the reply above too, while the reply with the card has no text yet", async () => {
    joined.reply("I checked it.", 1);
    await feed.openAsync();
    await feed.playAsync(JoinedFiles.momentOf("edits", 2, [first], MessageStatus.Running));
    await feed.changeAsync(Resources.showLastTextOnlySetting, true);

    expect(joined.owners).toEqual(["m2"]);
    AppearanceFixture.expectPixels(joined.gaps.text, joined.gaps.expected);
  });

  it("starts a new card after another teammate's reply and after a message from the person", async () => {
    joined.reply("I fixed the link.", 1, first);
    feed.reply("Thanks.", 2, "Bob");
    joined.reply("I fixed it again.", 3, second);
    feed.own("Go on.", 4);
    joined.reply("I added a test.", 5, added);
    await feed.openAsync();

    expect([joined.owners, joined.summaries]).toEqual([["m1", "m3", "m5"], ["Edited 1 file +2 -1", "Edited 1 file +1 -1", "Added 1 file +1 -0"]]);
  });

  it("shows each reply's change to a chosen file, in the replies' order, with a line between them", async () => {
    joined.reply("I fixed the link.", 1, first).reply("I fixed it again.", 2, second);
    await feed.openAsync();
    await joined.openListAsync();

    await joined.openFileAsync("a.ts");

    expect(joined.lines).toEqual(["@@ -1 +1,2 @@", "-one", "+two", "+three", "next reply: @@ -2 +2 @@", "-three", "+four"]);
  });

  it("shows no line between the replies' changes when the later one deleted the file and brings none of its lines", async () => {
    joined.reply("I fixed the link.", 1, first).reply("I dropped the page.", 2, JoinedFiles.edit("a.ts", "", "delete"));
    await feed.openAsync();
    await joined.openListAsync();

    await joined.openFileAsync("a.ts");

    expect([joined.files, joined.lines]).toEqual([["a.ts Deleted +2 -1"], ["@@ -1 +1,2 @@", "-one", "+two", "+three"]]);
  });

  it("keeps the card under the reply above until a running reply shows something, then grows under that one and moves no text above", async () => {
    joined.reply("I fixed the link.", 1, first).reply("I checked it.", 2);
    await feed.openAsync();
    const parts = ["m1", "m2"].map(id => new WatchedPart(id, () => feed.all(`[data-message-id=${id}] .nol-markdown-paragraph`)[0]));
    const seen: string[] = [];
    const moments = [JoinedFiles.momentOf("waits", 3, [], MessageStatus.Pending), JoinedFiles.momentOf("runs", 3, [], MessageStatus.Running),
      JoinedFiles.momentOf("edits", 3, [second], MessageStatus.Running), JoinedFiles.momentOf("edits more", 3, [second, added], MessageStatus.Running),
      JoinedFiles.momentOf("ended", 3, [second, added, JoinedFiles.said("Done.", 2)], MessageStatus.Completed)];
    for (const moment of moments) {
      const shifts = await PartShifts.duringAsync(feed.view, parts, () => feed.playAsync(moment));
      seen.push(`${moment.name}: ${joined.owners.join(" ")}, ${joined.summaries.join()}, ${shifts.join(", ")}`);
    }

    expect(seen).toEqual(["waits: m2, Edited 1 file +2 -1, m1 0 px, m2 0 px", "runs: m2, Edited 1 file +2 -1, m1 0 px, m2 0 px",
      "edits: m3, Edited 1 file +3 -2, m1 0 px, m2 0 px", "edits more: m3, Added 1 file, edited 1 file +4 -2, m1 0 px, m2 0 px",
      "ended: m3, Added 1 file, edited 1 file +4 -2, m1 0 px, m2 0 px"]);
  });

  it("keeps what the person opened when another reply joins, and what they folded", async () => {
    joined.reply("I fixed the link.", 1, first);
    await feed.openAsync();
    await joined.openListAsync();
    await joined.openFileAsync("a.ts");

    await feed.playAsync(JoinedFiles.momentOf("joins", 2, [second, JoinedFiles.said("I fixed it again.")], MessageStatus.Completed));
    const opened = [joined.owners.join(), joined.files.length, joined.lines.length];
    await joined.openFileAsync("a.ts");
    await joined.openListAsync();
    await feed.playAsync(JoinedFiles.momentOf("joins too", 3, [added, JoinedFiles.said("I added a test.", 2)], MessageStatus.Completed));

    expect([opened, [joined.owners.join(), joined.files.length, joined.lines.length]]).toEqual([["m2", 1, 7], ["m3", 0, 0]]);
  });

  it("loads the rest of an earlier reply's cut diff for the card, says when that failed, and loads it once Retry is pressed", async () => {
    const whole = "@@ -1 +1,2 @@\n-one\n+two\n+three\n";
    const failing = new DeferredResponse();
    const reads = [failing.promise];
    feed.context.answer(MethodName.MessageContentRead, () => reads.shift() ?? new ContentRange(whole, whole.length, true).toJson());
    joined.reply("I fixed the link.", 1, JoinedFiles.cut("a.ts", whole)).reply("I fixed it again.", 2, second);
    await feed.openAsync();
    await Wait.until(() => expect(feed.shownTexts(".clipped-note")).toEqual([Resources.loadingRestLabel]));
    const loading = joined.summaries;

    failing.reject(new RefusedError("Gone.", ErrorCode.NotFound, "m1"));
    await Wait.until(() => expect(feed.all(".clipped-retry")).toHaveLength(1));
    await feed.clickAsync(".clipped-retry");
    await Wait.until(() => expect(joined.summaries).toEqual(["Edited 1 file +3 -2"]));

    expect(loading).toEqual(["Edited 1 file +1 -1"]);
    expect(feed.all(".clipped-note, .clipped-retry")).toEqual([]);
  });

  it("adds up the counts shortened replies came with, and reads only an opened file's diffs, from each of the replies that changed it", async () => {
    const diff = "@@ -1 +1,2 @@\n-one\n+two\n+three\n";
    feed.context.answer(MethodName.MessageContentRead, () => new ContentRange(diff, diff.length, true).toJson());
    joined.shortened("I fixed the link.", 1, [new FileChangeSummary("a.ts", "update", 7, 2, true), new FileChangeSummary("c.ts", "update", 5, 1, true)],
      JoinedFiles.cut("a.ts", diff), JoinedFiles.cut("c.ts", diff, 1))
      .reply("I fixed it again.", 2, second)
      .shortened("I dropped c.ts.", 3, [new FileChangeSummary("c.ts", "delete", 0, 9, true)], JoinedFiles.cut("c.ts", diff));
    await feed.openAsync();
    await joined.openListAsync();
    const counts = joined.files;
    const unopened = feed.context.count(MethodName.MessageContentRead);

    await joined.openFileAsync("a.ts");
    await Wait.until(() => expect(joined.lines).toEqual(["@@ -1 +1,2 @@", "-one", "+two", "+three", "next reply: @@ -2 +2 @@", "-three", "+four"]));
    const reads = feed.context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.MessageContentRead))
      .map(t => MessageContentReadParams.fromJson(t.parameters)).map(t => `${t.messageId} ${t.sequence}`);
    await joined.openFileAsync("c.ts");
    await Wait.until(() => expect(joined.lines).toHaveLength(15));

    expect([counts, joined.files]).toEqual([["a.ts Edited +8 -3", "c.ts Deleted +5 -10"], ["a.ts Edited +8 -3", "c.ts Deleted +5 -10"]]);
    expect([unopened, reads, feed.context.count(MethodName.MessageContentRead)]).toEqual([0, ["m1 0"], 3]);
  });
});
