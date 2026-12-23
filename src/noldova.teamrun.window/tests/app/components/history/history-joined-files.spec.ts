/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  AttachmentContent, ContentRange, CutRange, DetailKind, ErrorCode, FileChangeReader, FileChangeSummary, Message, MessageContentReadParams, MessageDetail,
  MessageStatus, MethodName
} from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { Resources } from "../../../../src/resources";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { ImagePixels } from "../../../fixtures/image-pixels.fixture";
import { JoinedFiles } from "../../../fixtures/joined-files.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { PartShifts } from "../../../fixtures/part-shifts.fixture";
import { RefusedError } from "../../../fixtures/refused-error.fixture";
import { ReplyMoment } from "../../../fixtures/reply-moment.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { WatchedPart } from "../../../fixtures/watched-part.fixture";

describe("HistoryComponent with the edited files of replies joined under one header", () => {
  const first = JoinedFiles.edit("a.ts", "@@ -1 +1,2 @@\n-one\n+two\n+three\n");
  const second = JoinedFiles.edit("a.ts", "@@ -2 +2 @@\n-three\n+four\n");
  const added = JoinedFiles.edit("b.ts", "new\n", "add", 1);
  const firstDiff = "@@ -1 +1,2 @@\n-one\n+two\n+three\n";
  const secondDiff = "@@ -2 +2 @@\n-three\n+four\n";
  const grownDiff = "@@ -1 +1,3 @@\n-one\n-zero\n+two\n+three\n+four\n";
  const firstLines = ["@@ -1 +1,2 @@", "-one", "+two", "+three"];
  const secondLines = ["next reply: @@ -2 +2 @@", "-three", "+four"];
  const edited = new FileChangeSummary("a.ts", "update", 2, 1, true);
  const editedTwice = new FileChangeSummary("a.ts", "update", 3, 2, true);
  let newer: DeferredResponse;
  let feed: OtherChatsFeed;
  let joined: JoinedFiles;

  beforeEach(() => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).own("Check the release.", 0);
    joined = new JoinedFiles(feed);
    newer = new DeferredResponse();
  });

  afterEach(() => feed.release());

  const lengthOf = (value: string): number => {
    const probe = Required.of(Required.of(feed.all("nol-teamrun-edited-files").at(-1)).parentElement).appendChild(document.createElement("span"));
    probe.style.cssText = `display: block; margin-block-start: ${value}`;
    const length = Number.parseFloat(getComputedStyle(probe).marginBlockStart);
    probe.remove();
    return length;
  };

  const footerGap = (): number => {
    const message = Required.of(feed.all("nol-message.nol-message-guttered").at(-1));
    return Required.of(message.querySelector(".nol-message-footer")).getBoundingClientRect().top
      - Required.of([...message.querySelectorAll(".nol-markdown-paragraph")].at(-1)).getBoundingClientRect().bottom;
  };

  const cardRoom = (): number => lengthOf("calc(var(--nol-teamrun-part-gap) - var(--nol-space-2))");

  it("shows one card, under the last of the replies, that lists each file once with its counts added up", async () => {
    joined.reply("I fixed the link.", 1, first).reply("I checked it.", 2).reply("I added a test.", 3, second, added);
    await feed.openAsync();
    const folded = joined.files.length;

    await joined.openListAsync();

    expect([joined.owners, joined.summaries, folded]).toEqual([["m3"], ["Added 1 file, edited 1 file +4 -2"], 0]);
    expect(joined.files).toEqual(["a.ts Edited +3 -2", "b.ts Added +1 -0"]);
  });

  it("shows no line counts in the joined card for files without lines, and the sums once another reply's file has some", async () => {
    joined.reply("I drew the chart.", 1, JoinedFiles.edit("north.png", String.empty, "add")).reply("I drew it again.", 2, JoinedFiles.edit("north.png", String.empty));
    await feed.openAsync();
    const folded = joined.summaries;
    await joined.openListAsync();
    const pictures = [folded, joined.summaries, joined.files];

    await feed.playAsync(JoinedFiles.momentOf("writes", 3, [added, JoinedFiles.said("I added a test.", 2)], MessageStatus.Completed));
    const summaries = joined.summaries;
    if (joined.files.length === 0)
      await joined.openListAsync();

    expect(pictures).toEqual([["Added 1 file"], ["Added 1 file"], ["north.png Added"]]);
    expect([summaries, joined.files]).toEqual([["Added 2 files +1 -0"], ["north.png Added", "b.ts Added +1 -0"]]);
  });

  it("lines up the numbers, the words and the arrows of the files several replies edited", async () => {
    joined.reply("I fixed the link.", 1, first).reply("I drew the chart.", 2, JoinedFiles.edit("north.png", String.empty, "add")).reply("I added a test.", 3, second, added);
    await feed.openAsync();
    await joined.openListAsync();
    const edgesOf = (selector: string, edge: "left" | "right"): readonly number[] =>
      [...new Set(feed.all(`nol-teamrun-edited-files .file ${selector}`).map(t => Math.round(t.getBoundingClientRect()[edge] * 4) / 4))];

    expect(joined.files).toEqual(["a.ts Edited +3 -2", "north.png Added", "b.ts Added +1 -0"]);
    expect([edgesOf(".added", "right"), edgesOf(".removed", "right"), edgesOf(".kind", "left"), edgesOf(".arrow", "right")].map(t => t.length)).toEqual([1, 1, 1, 1]);
  });

  it("shows the card under the last reply also when that one edited nothing, and with Show only a reply's last text on", async () => {
    joined.reply("I fixed the link.", 1, first).reply("Nothing is left.", 2);
    await feed.openAsync();
    const open = [joined.owners, joined.summaries];

    await feed.changeAsync(Resources.showLastTextOnlySetting, true);

    expect([open, [joined.owners, joined.summaries]]).toEqual([[["m2"], ["Edited 1 file +2 -1"]], [["m2"], ["Edited 1 file +2 -1"]]]);
  });

  it.each([1, 3])("puts the card the copy's part gap below the last text, and as far above the footer as a last text, with %i replies", async count => {
    for (let minute = 1; minute <= count; minute++)
      joined.reply("I fixed the link.", minute, first);
    feed.own("Is it live?", 8).reply("It is.", 9);
    await feed.openAsync();
    const open = [joined.gaps, footerGap()] as const;
    await feed.changeAsync(Resources.showLastTextOnlySetting, true);
    const lastTextOnly = [joined.gaps, footerGap()] as const;

    const partGap = lengthOf("var(--nol-teamrun-part-gap)");

    expect([cardRoom() > 0, partGap > AppearanceFixture.measureLook("message-block-gap")]).toEqual([true, true]);
    for (const [gaps, belowText] of [open, lastTextOnly]) {
      expect(belowText).toBeGreaterThan(0);
      AppearanceFixture.expectPixels(gaps.text, partGap);
      AppearanceFixture.expectPixels(gaps.footer, belowText);
    }
  });

  it.each([["inline in its last sentence", "See ![the chart](out/chart.png) here."], ["alone in its last paragraph", "Visitors rose:\n\n![the chart](out/chart.png)"]])(
    "puts the card the copy's part gap below a picture %s, as below a text", async (_, words) => {
      feed.context.answer(MethodName.WrittenImageRead, () => new AttachmentContent("chart.png", "image/png", 4, ImagePixels.png(160, 90, "teal")).toJson());
      joined.reply(words, 1, JoinedFiles.edit("D:\\repo\\out\\chart.png", String.empty, "add", 0), JoinedFiles.edit("D:\\repo\\notes.md", "+a\n", "add", 1));
      await feed.openAsync();
      await Wait.until(() => expect(feed.all(".nol-teamrun-image-frame img")).toHaveLength(1));
      const frame = Required.of(feed.all(".markdown-image .nol-teamrun-image-frame")[0]).getBoundingClientRect();
      const card = Required.of(feed.all("nol-teamrun-edited-files").at(-1)).getBoundingClientRect();

      AppearanceFixture.expectPixels(card.top - frame.bottom, lengthOf("var(--nol-teamrun-part-gap)"));
    });

  it("puts the card the card's room under the header of the reply it is in, while that reply runs with no text yet", async () => {
    joined.reply("I checked it.", 1);
    await feed.openAsync();
    await feed.playAsync(JoinedFiles.momentOf("edits", 2, [first], MessageStatus.Running));
    await feed.changeAsync(Resources.showLastTextOnlySetting, true);
    const card = Required.of(feed.all("nol-teamrun-edited-files").at(-1)).getBoundingClientRect().top;
    const header = Required.of(feed.all("[data-message-id=m2] .nol-message-content")[0]).getBoundingClientRect().top;

    expect(joined.owners).toEqual(["m2"]);
    expect(Math.abs(card - header - cardRoom())).toBeLessThan(1);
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

  it("keeps a file that replies moved and edited in one row at its last path, and a new file at its old path in a row of its own", async () => {
    const moved = (to: string): string => JSON.stringify({ type: "update", move_path: to });
    joined.reply("I fixed the link.", 1, first).reply("I moved it.", 2, JoinedFiles.edit("a.ts", String.empty, moved("b.ts")))
      .reply("I fixed it again.", 3, JoinedFiles.edit("b.ts", secondDiff), JoinedFiles.edit("b.ts", String.empty, moved("c.ts"), 1))
      .reply("I added a new one.", 4, JoinedFiles.edit("a.ts", "new\n", "add"));
    await feed.openAsync();
    await joined.openListAsync();
    await joined.openFileAsync("c.ts");
    const open = [joined.summaries, joined.files, joined.lines];
    await joined.openFileAsync("c.ts");

    await joined.openFileAsync("a.ts");

    expect(open).toEqual([["Added 1 file, moved 1 file +4 -2"], ["c.ts Moved +3 -2", "a.ts Added +1 -0"], [...firstLines, ...secondLines]]);
    expect(joined.lines).toEqual(["+new"]);
  });

  it("keeps an open and wrapped diff with its file while replies move files, swap them and reuse their paths", async () => {
    const moved = (from: string, to: string): MessageDetail => JoinedFiles.edit(from, String.empty, JSON.stringify({ type: "update", move_path: to }));
    const grown = (sequence: number, ...steps: readonly MessageDetail[]): readonly (readonly [number, readonly MessageDetail[]])[] => steps.map((_, last) =>
      [sequence, steps.slice(0, last + 1).map((t, index) => new MessageDetail(index, t.kind, t.text, t.payload, t.createdAt))]);
    const updates = [
      ...grown(2, moved("a.ts", "b.ts"), JoinedFiles.edit("a.ts", "new\n", "add"), moved("a.ts", "t.ts"), moved("b.ts", "a.ts"), moved("t.ts", "b.ts")),
      ...grown(3, JoinedFiles.edit("b.ts", String.empty, "delete"), JoinedFiles.edit("b.ts", "again\n", "add"), moved("a.ts", "c.ts"))
    ];
    const seen: (readonly string[])[] = [];
    joined.reply("I fixed the link.", 1, first);
    await feed.openAsync();
    await joined.openListAsync();
    await joined.openFileAsync("a.ts");
    await feed.clickAsync("nol-teamrun-edited-files button.wrap");

    for (const [sequence, details] of updates) {
      await feed.playAsync(JoinedFiles.momentOf("moves", sequence, details, MessageStatus.Running));
      seen.push([...joined.openFiles, ...joined.lines]);
    }

    const at = (path: string): readonly string[] => [`${path} wrapped`, ...firstLines];
    expect(seen).toEqual(["b.ts", "b.ts", "b.ts", "a.ts", "a.ts", "a.ts", "a.ts", "c.ts"].map(at));
    await joined.openFileAsync("c.ts");
    expect([joined.openFiles, joined.lines]).toEqual([[], []]);
  });

  it("lists nothing for a file that only moved away and back, but counts the file it replaced there as part of it", async () => {
    const moves = [["a.ts", "b.ts"], ["b.ts", "a.ts"]].map(([from = String.empty, to]) =>
      JoinedFiles.edit(from, String.empty, JSON.stringify({ type: "update", move_path: to })));
    joined.reply("I tried another name.", 1, ...moves);
    feed.own("Go on.", 2);
    joined.reply("I fixed it.", 3, JoinedFiles.edit("b.ts", firstDiff)).reply("I tried another name.", 4, ...moves);
    feed.own("Go on.", 5);
    joined.reply("I fixed it.", 6, JoinedFiles.edit("b.ts", firstDiff))
      .shortened("I tried another name.", 7, new FileChangeReader().summariesIn(moves), ...moves);
    await feed.openAsync();

    expect([joined.owners, joined.summaries]).toEqual([["m4", "m7"], ["Edited 1 file +2 -1", "Edited 1 file +2 -1"]]);
  });

  it.each<[string, readonly number[]]>([["one reply", [6]], ["a reply that moved the file onto the other", [3, 2, 1]], ["replies that moved it there over another place", [3, 1, 2]],
    ["a reply for each step", [1, 1, 1, 1, 1, 1]]])(
    "shows the lines of two files that became one in the order of the steps, with a line only between replies, in %s", async (_, counts) => {
    const moved = (from: string, to: string, sequence: number): MessageDetail => JoinedFiles.edit(from, String.empty, JSON.stringify({ type: "update", move_path: to }), sequence);
    const steps = [JoinedFiles.edit("a.ts", "+one\n", "update", 1), JoinedFiles.edit("b.ts", "+two\n", "update", 2), JoinedFiles.edit("a.ts", "+three\n", "update", 3),
      moved("a.ts", "t.ts", 4), moved("t.ts", "b.ts", 5), JoinedFiles.edit("b.ts", "+four\n", "update", 6)];
    const texts = ["+one", "+two", "+three", "+four"];
    const places = [0, 1, 2, 5];
    const starts = counts.map((_count, index) => counts.slice(0, index).reduce((sum, t) => sum + t, 0));
    for (const [index, start] of starts.entries())
      joined.reply(`Step ${index + 1}.`, index + 1, ...steps.slice(start, start + (counts[index] ?? 0)));
    await feed.openAsync();
    await joined.openListAsync();

    await joined.openFileAsync("b.ts");

    const replyOf = (place: number): number => starts.findLastIndex(t => t <= place);
    expect(joined.files).toHaveLength(1);
    expect(joined.lines).toEqual(texts.map((text, index) =>
      index > 0 && replyOf(places[index] ?? 0) !== replyOf(places[index - 1] ?? 0) ? `next reply: ${text}` : text));
  });

  it("shows them in that order also once the diffs of a shortened reply are read", async () => {
    const diffs = new Map([[1, "+one\n"], [2, "+two\n"], [3, "+three\n"]]);
    feed.context.answer(MethodName.MessageContentRead, payload => {
      const diff = diffs.get(MessageContentReadParams.fromJson(payload).sequence) ?? String.empty;
      return new ContentRange(diff, diff.length, true).toJson();
    });
    joined.shortened("I fixed both.", 1, [new FileChangeSummary("a.ts", "update", 2, 0, true), new FileChangeSummary("b.ts", "update", 1, 0, true)],
      JoinedFiles.cut("a.ts", "+one\n", 1), JoinedFiles.cut("b.ts", "+two\n", 2), JoinedFiles.cut("a.ts", "+three\n", 3))
      .reply("I made them one.", 2, JoinedFiles.edit("a.ts", String.empty, JSON.stringify({ type: "update", move_path: "b.ts" })));
    await feed.openAsync();
    await joined.openListAsync();

    await joined.openFileAsync("b.ts");

    await Wait.until(() => expect(joined.lines).toEqual(["+one", "+two", "+three"]));
  });

  it("reads only the diffs of a moved file's own changes, under the path each reply had it at", async () => {
    const diff = "@@ -1 +1 @@\n-a\n+b\n";
    feed.context.answer(MethodName.MessageContentRead, () => new ContentRange(diff, diff.length, true).toJson());
    const moved = new FileChangeSummary("b.ts", "move", 1, 1, true, false, ["a.ts"]);
    joined.shortened("I moved it.", 1, [moved, new FileChangeSummary("d.ts", "update", 1, 1, true)],
      JoinedFiles.cutMove("a.ts", "b.ts", diff), JoinedFiles.cut("d.ts", diff, 1))
      .shortened("I fixed it.", 2, [new FileChangeSummary("b.ts", "update", 1, 1, true)], JoinedFiles.cut("b.ts", diff));
    await feed.openAsync();
    await joined.openListAsync();

    await joined.openFileAsync("b.ts");
    await Wait.until(() => expect(joined.lines).toEqual(["@@ -1 +1 @@", "-a", "+b", "next reply: @@ -1 +1 @@", "-a", "+b"]));
    const reads = feed.context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.MessageContentRead))
      .map(t => MessageContentReadParams.fromJson(t.parameters)).map(t => `${t.messageId} ${t.sequence}`);

    expect([joined.files, reads]).toEqual([["b.ts Moved +2 -2", "d.ts Edited +1 -1"], ["m1 0", "m2 0"]]);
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

  it("keeps the card under the reply above while a woken reply runs and edits on the line, and after it ends lists its files with its own change on the line, with Show only a reply's last text on",
    async () => {
    const woken = [new MessageDetail(0, DetailKind.Note, "Started when a background task ended.", { source: "wake" }, SampleData.timestamp),
      new MessageDetail(1, DetailKind.Command, "> ls", { tool: "Bash", toolUseId: "b1" }, SampleData.timestamp)];
    feed.set(Resources.showLastTextOnlySetting, true);
    await feed.openAsync();
    await feed.playAsync(JoinedFiles.momentOf("edits", 1, [first, JoinedFiles.said("I fixed the link.")], MessageStatus.Running));
    await feed.playAsync(new ReplyMoment("looks", 2, "m1", woken, MessageStatus.Running));
    const looked = [joined.owners, joined.summaries];
    const edited = [...woken, JoinedFiles.edit("a.ts", secondDiff, "update", 2)];
    await feed.playAsync(new ReplyMoment("edits too", 2, "m1", edited, MessageStatus.Running));
    const running = [joined.owners, joined.summaries];
    await feed.playAsync(new ReplyMoment("ends", 2, "m1", edited, MessageStatus.Completed));
    const kept = [joined.owners, joined.summaries];
    await joined.openListAsync();
    await joined.openFileAsync("a.ts");
    const lines = joined.lines;
    await feed.reopenAsync();
    const reopened = [joined.owners, joined.summaries];
    await feed.clickAsync(".activity-toggle");
    await feed.clickAsync("nol-teamrun-work-line .work-open");

    expect([looked, running, kept, reopened]).toEqual([[["m1"], ["Edited 1 file +2 -1"]], [["m1"], ["Edited 1 file +2 -1"]], [["m1"], ["Edited 1 file +3 -2"]],
      [["m1"], ["Edited 1 file +3 -2"]]]);
    expect(lines).toEqual([...firstLines, ...secondLines]);
    expect(feed.all("nol-teamrun-work-line .work-text[data-entry='m2:files']").map(t => t.textContent.trim())).toEqual(["Edited 1 file"]);
    await feed.clickAsync("nol-teamrun-work-line .work-row:has([data-entry='m2:files'])");
    for (const folded of feed.all("nol-teamrun-work-line .work-files button.header[aria-expanded=false]"))
      folded.click();
    await feed.view.settleAsync();
    await feed.clickAsync("nol-teamrun-work-line .work-files button.name");

    await Wait.until(() => expect(feed.all("nol-teamrun-work-line .work-files .diff > div").map(t => t.textContent)).toEqual(["@@ -2 +2 @@", "-three", "+four"]));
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

  it("keeps an open file's lines in place while its growing edit is read again, and when that fails, until Retry has read it", async () => {
    const reads = [new ContentRange(firstDiff, firstDiff.length, true).toJson(), newer.promise];
    feed.context.answer(MethodName.MessageContentRead, () => reads.shift() ?? new ContentRange(grownDiff, grownDiff.length, true).toJson());
    await feed.openAsync();
    await feed.playShortenedAsync(JoinedFiles.momentOf("edits", 1, [JoinedFiles.cut("a.ts", firstDiff)], MessageStatus.Running), [edited]);
    await joined.openListAsync();
    await joined.openFileAsync("a.ts");
    await Wait.until(() => expect(joined.lines).toEqual(firstLines));
    const edits = [JoinedFiles.cut("a.ts", grownDiff)];
    const line = new WatchedPart("line", () => feed.all("nol-teamrun-edited-files .diff > div")[3]);

    const shifts = await PartShifts.duringAsync(feed.view, [line], async () => {
      await feed.playShortenedAsync(JoinedFiles.momentOf("edits again", 1, edits, MessageStatus.Running), [editedTwice]);
      await Wait.until(() => expect(feed.shownTexts(".clipped-note")).toEqual([Resources.loadingRestLabel]));
    });
    const loading = [joined.files, joined.lines];
    newer.reject(new RefusedError("Gone.", ErrorCode.NotFound, "m1"));
    await Wait.until(() => expect(feed.all(".clipped-retry")).toHaveLength(1));
    const failed = [joined.files, joined.lines];
    const asked = feed.context.count(MethodName.MessageContentRead);
    for (const text of ["I", "I fixed", "I fixed it."])
      await feed.playShortenedAsync(JoinedFiles.momentOf("says", 1, [...edits, JoinedFiles.said(text)], MessageStatus.Running), [editedTwice]);
    const streamed = [feed.context.count(MethodName.MessageContentRead), feed.all(".clipped-retry").length, joined.lines];
    await feed.clickAsync(".clipped-retry");
    await Wait.until(() => expect(joined.lines).toEqual(["@@ -1 +1,3 @@", "-one", "-zero", "+two", "+three", "+four"]));

    expect(shifts).toEqual(["line 0 px"]);
    expect([loading, failed]).toEqual([[["a.ts Edited +3 -2"], firstLines], [["a.ts Edited +3 -2"], firstLines]]);
    expect([asked, streamed, feed.context.count(MethodName.MessageContentRead)]).toEqual([2, [2, 1, firstLines], 3]);
    expect(feed.all(".clipped-note, .clipped-retry")).toEqual([]);
  });

  it("keeps an open file's lines when another reply joins while edits of both are unread, and asks for none again as it writes", async () => {
    const reads = [new ContentRange(firstDiff, firstDiff.length, true).toJson(), newer.promise];
    feed.context.answer(MethodName.MessageContentRead, () => reads.shift() ?? new DeferredResponse().promise);
    await feed.openAsync();
    await feed.playShortenedAsync(JoinedFiles.momentOf("edits", 1, [JoinedFiles.cut("a.ts", firstDiff)], MessageStatus.Running), [edited]);
    await joined.openListAsync();
    await joined.openFileAsync("a.ts");
    await Wait.until(() => expect(joined.lines).toEqual(firstLines));
    const parts = [new WatchedPart("header", () => feed.all("nol-teamrun-edited-files .header")[0]),
      new WatchedPart("line", () => feed.all("nol-teamrun-edited-files .diff > div")[3])];
    const shifts = await PartShifts.duringAsync(feed.view, parts, () => feed.playShortenedAsync(JoinedFiles.momentOf("edits again", 1,
      [JoinedFiles.cut("a.ts", firstDiff), JoinedFiles.cut("a.ts", secondDiff, 1)], MessageStatus.Running), [editedTwice]));
    await feed.playShortenedAsync(JoinedFiles.momentOf("ends", 1, [JoinedFiles.cut("a.ts", firstDiff), JoinedFiles.cut("a.ts", secondDiff, 1),
      JoinedFiles.said("I fixed it.", 2)], MessageStatus.Completed), [editedTwice]);
    newer.reject(new RefusedError("Gone.", ErrorCode.NotFound, "m1"));
    await Wait.until(() => expect(feed.all(".clipped-retry")).toHaveLength(1));

    await feed.playShortenedAsync(JoinedFiles.momentOf("joins", 2, [JoinedFiles.cut("a.ts", secondDiff)], MessageStatus.Running), [edited]);
    const asked = feed.context.count(MethodName.MessageContentRead);
    for (const text of ["I", "I checked", "I checked it."])
      await feed.playShortenedAsync(JoinedFiles.momentOf("says", 2, [JoinedFiles.cut("a.ts", secondDiff), JoinedFiles.said(text)], MessageStatus.Running),
        [edited]);

    expect(shifts[1]).toBe(shifts[0]?.replace("header", "line"));
    expect([joined.owners, joined.files, joined.lines]).toEqual([["m2"], ["a.ts Edited +5 -3"], firstLines]);
    expect([asked, feed.context.count(MethodName.MessageContentRead)]).toEqual([3, 3]);
  });

  it("says that the steps left out of a reply far above couldn't be read, with Retry, and shows its change once they are", async () => {
    const answers = [(): Promise<never> => Promise.reject(new RefusedError("Gone.", ErrorCode.NotFound, "m1"))];
    const whole = JoinedFiles.replyOf(1, "I fixed the link.", first);
    const rest = new Message("m1", "c1", 1, whole.author, "m0", whole.status, whole.details, whole.provenance, whole.createdAt, whole.startedAt,
      whole.endedAt, [], "lead", "Lead");
    feed.context.answer(MethodName.MessageDetailsPage, () => answers.shift()?.() ?? newer.promise);
    joined.shortened("I fixed the link.", 1, [edited]);
    feed.leaveOutSteps();
    for (let minute = 2; minute <= 30; minute++)
      joined.reply("I checked it. ".repeat(60), minute);
    await feed.openAsync();
    await feed.scrollToEndAsync();
    await joined.openListAsync();

    await joined.openFileAsync("a.ts");
    await Wait.until(() => expect(feed.all(".clipped-retry")).toHaveLength(1));
    const failed = [feed.messageIds().includes("m1"), feed.shownTexts(".clipped-note .nol-teamrun-note-line-text"), joined.lines,
      feed.context.count(MethodName.MessageDetailsPage)];
    await feed.clickAsync(".clipped-retry");
    const retried = [feed.shownTexts(".clipped-note"), feed.all(".clipped-retry")];
    newer.resolve(rest.toJson());
    await Wait.until(() => expect(joined.lines).toEqual(firstLines));

    expect(failed).toEqual([false, [Resources.clippedDiffsNote], [], 1]);
    expect(retried).toEqual([[Resources.loadingRestLabel], []]);
    expect([feed.context.count(MethodName.MessageDetailsPage), feed.all(".clipped-note, .clipped-retry")]).toEqual([2, []]);
  });

  it("keeps the counts and an open file's lines while a live event's new edit is read and after that failed, and shows both once Retry read it", async () => {
    const reads = [newer.promise];
    feed.context.answer(MethodName.MessageContentRead, () => reads.shift() ?? new ContentRange(secondDiff, secondDiff.length, true).toJson());
    await feed.openAsync();
    await feed.playAsync(JoinedFiles.momentOf("edits", 1, [first], MessageStatus.Running));
    await joined.openListAsync();
    await joined.openFileAsync("a.ts");
    const seen: (readonly string[])[] = [];

    await feed.appendAsync(1, JoinedFiles.cut("a.ts", secondDiff, 1));
    seen.push(joined.files, joined.lines, feed.shownTexts(".clipped-note"));
    await feed.appendAsync(1, JoinedFiles.said("I", 2));
    seen.push(joined.files, joined.lines);
    newer.reject(new RefusedError("Gone.", ErrorCode.NotFound, "m1"));
    await Wait.until(() => expect(feed.all(".clipped-retry")).toHaveLength(1));
    await feed.appendAsync(1, JoinedFiles.said("I fixed it.", 2));
    seen.push(joined.files, joined.lines);
    const asked = feed.context.count(MethodName.MessageContentRead);
    await feed.clickAsync(".clipped-retry");
    await Wait.until(() => expect(joined.lines).toEqual([...firstLines, "@@ -2 +2 @@", "-three", "+four"]));

    const counts = ["a.ts Edited +2 -1"];
    expect(seen).toEqual([counts, firstLines, [Resources.loadingRestLabel], counts, firstLines, counts, firstLines]);
    expect([asked, joined.files, feed.all(".clipped-note, .clipped-retry")]).toEqual([1, ["a.ts Edited +3 -2"], []]);
  });

  it("keeps the counts a shortened reply came with through live events, and an open file's lines while its edit grows by one", async () => {
    const reads = [new ContentRange(firstDiff, firstDiff.length, true).toJson(), newer.promise];
    feed.context.answer(MethodName.MessageContentRead, () => reads.shift() ?? new DeferredResponse().promise);
    await feed.openAsync();
    await feed.playShortenedAsync(JoinedFiles.momentOf("edits", 1, [JoinedFiles.cut("a.ts", firstDiff)], MessageStatus.Running), [edited]);
    await feed.appendAsync(1, JoinedFiles.said("I", 1));
    const unopened = [joined.summaries, feed.context.count(MethodName.MessageContentRead)];
    await joined.openListAsync();
    await joined.openFileAsync("a.ts");
    await Wait.until(() => expect(joined.lines).toEqual(firstLines));

    await feed.appendAsync(1, JoinedFiles.cut("a.ts", grownDiff));
    await feed.appendAsync(1, JoinedFiles.said("I fixed it.", 1));
    const loading = [joined.files, joined.lines, feed.shownTexts(".clipped-note")];
    newer.resolve(new ContentRange(grownDiff, grownDiff.length, true).toJson());
    await Wait.until(() => expect(joined.lines).toEqual(["@@ -1 +1,3 @@", "-one", "-zero", "+two", "+three", "+four"]));

    expect([unopened, loading]).toEqual([[["Edited 1 file +2 -1"], 0], [["a.ts Edited +2 -1"], firstLines, [Resources.loadingRestLabel]]]);
    expect([joined.files, feed.context.count(MethodName.MessageContentRead)]).toEqual([["a.ts Edited +3 -2"], 2]);
  });

  it("reads a cut list of changes only for an open file, and after that failed not again when the chat is opened again, until Retry", async () => {
    const whole = { path: "a.ts", kind: "update", diff: firstDiff };
    const answers = [(): Promise<never> => Promise.reject(new RefusedError("Gone.", ErrorCode.NotFound, "m1"))];
    feed.context.answer(MethodName.MessageCutRead, () => answers.shift()?.() ?? new CutRange([whole], 1, true).toJson());
    joined.shortened("I fixed the link.", 1, [edited], JoinedFiles.cutList("a.ts", 1));
    await feed.openAsync();
    const folded = feed.context.count(MethodName.MessageCutRead);
    await joined.openListAsync();
    await joined.openFileAsync("a.ts");
    await Wait.until(() => expect(feed.all(".clipped-retry")).toHaveLength(1));

    await feed.view.showAsync("c2");
    await Wait.until(() => expect(feed.messageIds()).toEqual([]));
    await feed.view.showAsync("c1");
    await Wait.until(() => expect(feed.all(".clipped-retry")).toHaveLength(1));
    const reopened = feed.context.count(MethodName.MessageCutRead);
    await feed.clickAsync(".clipped-retry");
    await Wait.until(() => expect(joined.lines).toEqual(firstLines));

    expect([folded, reopened, feed.context.count(MethodName.MessageCutRead)]).toEqual([0, 1, 2]);
  });
});
