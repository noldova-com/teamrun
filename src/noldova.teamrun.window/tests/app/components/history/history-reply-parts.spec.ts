/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";
import { DetailKind, MessageDetail, MessageIdParams, MessageSender, MessageStatus, MethodName } from "@noldova/teamrun.protocol";
import { ClipboardWriter } from "@noldova/ui.components.angular";
import { ClipboardWriterFixture } from "@noldova/ui.components.angular/testing";
import { userEvent } from "vitest/browser";

import { EditedFilesFixture } from "../../../fixtures/edited-files.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { WorkingGroup } from "../../../fixtures/working-group.fixture";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent with one row that speaks for each part of a group of replies", () => {
  const stop = ".cancel, .work-stop";
  const dot = ".name-work .activity-dot, .footer-work .activity-dot, .work-dot";
  const lineTools = [".work-copy", ".work-stats"].map(t => `nol-teamrun-work-line ${t}`);
  const said = (text: string): MessageDetail => SampleData.detail(1, DetailKind.Text, text);
  const stepAt = (minute: number): MessageDetail =>
    new MessageDetail(0, DetailKind.Command, "> npm test\nPassed.", { tool: "Bash", toolUseId: `b${minute}` }, OtherChatsFeed.at(minute));
  let feed: OtherChatsFeed;

  beforeEach(() => {
    feed = new OtherChatsFeed();
    feed.context.answer(MethodName.MessageCancel, t => feed.messageAt(Number(MessageIdParams.fromJson(t).messageId.slice(1))).toJson());
  });

  afterEach(() => feed.release());

  const ownersOf = (selector: string): readonly string[] => feed.all(selector)
    .map(t => Object.isNull(t.closest("nol-teamrun-work-line")) ? t.closest<HTMLElement>("[data-message-id]")?.dataset["messageId"] ?? "none" : "the line");
  const stoppedAsync = async (): Promise<readonly string[]> => {
    await feed.clickAsync(stop);
    return feed.context.requests.filter(t => t.method === "teamrun.messageCancel").map(t => MessageIdParams.fromJson(t.parameters).messageId);
  };
  const clipboard = (): ClipboardWriterFixture => {
    const writer = TestBed.inject(ClipboardWriter);
    if (!(writer instanceof ClipboardWriterFixture))
      throw new Error("The clipboard is not the fixture's.");
    return writer;
  };
  const copiedAsync = async (): Promise<string> => {
    const writer = clipboard();
    Required.of(feed.all(".work-copy").at(-1)).click();
    await Wait.until(() => expect(writer.texts).toHaveLength(1));
    return writer.texts.join();
  };
  const notesAsync = async (): Promise<readonly (string | null)[]> => {
    Required.of(feed.all(".work-stats").at(-1)).click();
    await Wait.until(() => expect(document.querySelector("nol-teamrun-reply-stats")).not.toBeNull());
    return [...document.querySelectorAll("nol-teamrun-reply-stats .stats-note")].map(t => t.textContent);
  };
  const chatLine = (): OtherChatsFeed => feed.own("Build it.", 0).reply("I build it.", 1).from("Bob", "Is it out?", 2);
  const commandLine = (): OtherChatsFeed => feed.own("Build it.", 0).reply("I build it.", 1).put(2, "m1", [WorkingGroup.woke, stepAt(2)], MessageStatus.Completed, 2);

  describe.each([true, false])("with only the last text shown: %s", isLastTextOnly => {
    beforeEach(() => feed.set(Resources.showLastTextOnlySetting, isLastTextOnly));

    it.each([["another chat's message", chatLine], ["this chat's own command", commandLine]] as const)(
      "shows the one dot and the one Stop of a running check that each reply under the line of %s starts on that line, and stops the check from it", async (_, start) => {
        const seen: (readonly (readonly string[])[])[] = [];
        start();
        for (const [index, sequence] of [3, 5, 7].entries()) {
          if (index === 0)
            await feed.put(sequence, "m0", [stepAt(3), said("Part 1.")], MessageStatus.Completed, 3).openAsync();
          else
            await feed.putAsync(sequence, "m0", [stepAt(3 + index), said(`Part ${index + 1}.`)], MessageStatus.Completed, 3 + index);
          await feed.putAsync(sequence + 1, `m${sequence}`, [WorkingGroup.woke], MessageStatus.Running, 3 + index);
          seen.push([ownersOf(dot), ownersOf(stop)]);
          if (index < 2)
            await feed.putAsync(sequence + 1, `m${sequence}`, [WorkingGroup.woke], MessageStatus.Completed, 3 + index);
        }

        expect(seen).toEqual([1, 2, 3].map(() => [["the line"], ["the line"]]));
        expect(await stoppedAsync()).toEqual(["m8"]);
      });

    it("joins the reply to a command that the reply above started to that reply's name row, whose Copy takes both", async () => {
      await feed.own("Build it.", 0).reply("I build it.", 1).taskWake("The tests pass.", 2, "m1").openAsync();
      const named = ["m1", "m3"].filter(t => feed.all(`[data-message-id=${t}] .nol-message-author`).some(u => u.checkVisibility()));
      const writer = clipboard();
      await feed.clickAsync("[data-message-id=m1] .nol-message-copy");

      expect([feed.all("nol-teamrun-work-line").length, named]).toEqual([0, ["m1"]]);
      expect(writer.texts).toEqual(["I build it.\n\nThe tests pass."]);
    });

    it("keeps a running reply after a message that still waits on the name row above, since the waiting message draws no line", async () => {
      await chatLine().put(3, "m2", [], MessageStatus.Pending, 2).put(4, "m0", [stepAt(3)], MessageStatus.Running, 3).openAsync();

      expect([feed.all(".work-head").length, feed.all(".in-work-line").length, ownersOf(dot), ownersOf(stop)]).toEqual([0, 0, ["m1"], ["m1"]]);
      expect(await stoppedAsync()).toEqual(["m4"]);
    });

    it("keeps a finished reply after a message that still waits on the name row above, whose Copy takes it too, since the waiting message draws no line", async () => {
      await chatLine().put(3, "m2", [], MessageStatus.Pending, 2).put(4, "m0", [stepAt(3), said("It builds.")], MessageStatus.Completed, 3).openAsync();
      const writer = clipboard();
      await feed.clickAsync("[data-message-id=m1] .nol-message-copy");

      expect([feed.all(".work-head").length, feed.all(".in-work-line").length, feed.all(".work-tools").length]).toEqual([0, 0, 0]);
      expect(ownersOf(".nol-message-copy")).toEqual(["m0", "m1"]);
      expect(writer.texts).toEqual(["I build it.\n\nIt builds."]);
    });

    it("gives a running reply after a message that still waits its own name row, with its status and Stop, where no reply is above", async () => {
      await feed.own("Build it.", 0).from("Bob", "Is it out?", 2).put(2, "m1", [], MessageStatus.Pending, 2).put(3, "m0", [stepAt(3)], MessageStatus.Running, 3).openAsync();

      expect([feed.all("[data-message-id=m3] .nol-message-author").filter(t => t.checkVisibility()).length, ownersOf(dot), ownersOf(stop)]).toEqual([1, ["m3"], ["m3"]]);
      expect(await stoppedAsync()).toEqual(["m3"]);
    });

    it("keeps a reply after another reply's running check on the name row above, and leaves the check its own row with its dot and Stop", async () => {
      await feed.own("Build it.", 0).put(1, "m0", [stepAt(1), said("It builds.")], MessageStatus.Completed, 1).reply("The links are right.", 2)
        .put(3, "m1", [WorkingGroup.woke], MessageStatus.Running, 2).put(4, "m0", [stepAt(3), said("Nothing is left.")], MessageStatus.Completed, 3).openAsync();

      expect([feed.all(".work-head").length, feed.all(".in-work-line").length, ownersOf(dot), ownersOf(stop)]).toEqual([0, 0, ["the line"], ["the line"]]);
      expect(await stoppedAsync()).toEqual(["m3"]);
    });

    it("says how long all the replies under a line worked, up to the last one's time, and shows the line's buttons while the pointer or the focus is on any of them", async () => {
      await chatLine().put(3, "m0", [stepAt(3), said("First.")], MessageStatus.Completed, 3).put(4, "m0", [stepAt(8), said("Second, see [the page](https://noldova.com).")], MessageStatus.Completed, 8)
        .openAsync();
      const opacity = (): string => getComputedStyle(Required.of(feed.all(".work-tools")[0])).opacity;
      const rested = opacity();
      await userEvent.hover(Required.of(feed.all("[data-message-id=m4] .nol-markdown-paragraph")[0]));
      await Wait.until(() => expect(opacity()).toBe("1"));
      await userEvent.hover(Required.of(feed.all("[data-message-id=m0]")[0]));
      await Wait.until(() => expect(opacity()).toBe("0"));
      Required.of(feed.all("[data-message-id=m4] a")[0]).focus();
      await Wait.until(() => expect(opacity()).toBe("1"));

      expect(rested).toBe("0");
      expect([feed.shownTexts(".work-open .sent-toggle"), feed.shownTexts(".work-time")]).toEqual([["1 message from Bob \u00b7 worked for 2s"], ["\u00b7 12:02\u201312:08 PM"]]);
    });

    it("sends a reply's answer to another chat from under a line of other messages, in the line's list or in its place", async () => {
      const answer = new MessageDetail(1, DetailKind.Text, "It's out.", { replyTo: new MessageSender("c2", "bob", "Bob").toJson() }, OtherChatsFeed.at(3));
      await chatLine().put(3, "m0", [stepAt(3), answer], MessageStatus.Completed, 3).openAsync();
      const own = feed.all("[data-message-id=m3] .sent-line").length;
      await feed.clickAsync(".work-open");

      expect([feed.all("[data-message-id=m3]")[0]?.classList.contains("in-work-line"), own]).toEqual([true, isLastTextOnly ? 0 : 1]);
      expect(feed.shownTexts(".work-entry .work-text").filter(t => t.includes("Bob")).length).toBe(isLastTextOnly ? 2 : 1);
    });
  });

  it("keeps the stats opened from a line open while another reply under it runs, and counts that reply once it ends", async () => {
    await chatLine().reply("First.", 3).reply("Second.", 4).openAsync();
    const rows = (): number => document.querySelectorAll("nol-teamrun-reply-stats .stats-replies .stats-row").length;
    const seen: (readonly number[])[] = [];
    await notesAsync();
    seen.push([rows()]);
    for (const status of [MessageStatus.Running, MessageStatus.Completed]) {
      await feed.putAsync(5, "m0", [stepAt(5), said("Third.")], status, 5);
      seen.push([document.querySelectorAll("nol-teamrun-reply-stats").length, feed.all(".work-copy").length, rows()]);
    }

    expect(seen).toEqual([[2], [1, 0, 2], [1, 1, 3]]);
  });

  it("opens the date of a name right under a line below its time, off the line's words, and any other name's above", async () => {
    await chatLine().put(3, "m0", [said("It's out.")], MessageStatus.Completed, 3, "Max").openAsync();
    const placeOfAsync = async (id: string): Promise<readonly boolean[]> => {
      const time = Required.of(feed.all(`[data-message-id=${id}] .nol-message-header .nol-message-time`)[0]);
      await userEvent.hover(time);
      await Wait.until(() => expect(EditedFilesFixture.tooltip()).not.toBeNull());
      const shown = Required.of(EditedFilesFixture.tooltip()).getBoundingClientRect();
      await userEvent.unhover(time);
      await Wait.until(() => expect(EditedFilesFixture.tooltip()).toBeNull());
      const line = Required.of(feed.all("nol-teamrun-work-line")[0]).getBoundingClientRect();
      return [shown.top >= time.getBoundingClientRect().bottom, shown.top >= line.bottom || shown.bottom <= line.top];
    };

    expect([await placeOfAsync("m1"), await placeOfAsync("m3")]).toEqual([[false, true], [true, true]]);
  });

  describe("under an opened line taller than the view", () => {
    const count = 300;
    const openAsync = async (status: MessageStatus): Promise<void> => {
      feed.own("Collect the updates.", 0).reply("I collect them.", 0);
      for (let index = 1; index <= count; index++)
        feed.from("Bob", `Update ${index}.`, 1);
      await feed.reply("All parts are in.", 2).put(count + 3, "m0", [stepAt(3), said("They're checked.")], status, 3).openAsync();
      await feed.clickAsync(".work-open");
      await feed.readAsync(".work-entry", 20, 0);
      await Wait.until(() => expect(feed.all(`[data-message-id=m${count + 2}], [data-message-id=m${count + 3}]`)).toHaveLength(0));
    };

    it("copies every reply below from the line, and keeps its stats open, with no reply drawn", async () => {
      await openAsync(MessageStatus.Completed);
      const notes = await notesAsync();
      await feed.scrollByAsync(40);

      expect([notes, document.querySelectorAll("nol-teamrun-reply-stats").length]).toEqual([[Resources.noTokensReportedByAnyText], 1]);
      expect(await copiedAsync()).toBe("All parts are in.\n\nThey're checked.");
    });

    it("stops the second reply below from the line, with no reply drawn", async () => {
      await openAsync(MessageStatus.Running);

      expect([ownersOf(dot), ownersOf(stop), ...lineTools.map(t => feed.all(t).length)]).toEqual([["the line"], ["the line"], 0, 0]);
      expect(await stoppedAsync()).toEqual([`m${count + 3}`]);
    });
  });

  it.each([
    ["can't be read", 60, (all: OtherChatsFeed): OtherChatsFeed => all.failEarlier()], ["are still being read", 60, (all: OtherChatsFeed): OtherChatsFeed => all.holdEarlier()],
    ["are more than TeamRun reads at once", Resources.joinedRepliesReach + 60, (all: OtherChatsFeed): OtherChatsFeed => all]
  ] as const)("copies and counts the two replies under a line at once when the replies above it %s", async (_, count, prepare) => {
    feed.own("Check the parts.", 0);
    for (let index = 1; index <= count; index++)
      feed.reply(`Reply ${index}.`, index / 10);
    const minute = count / 10 + 1;
    await prepare(feed.from("Bob", "Is it out?", minute).reply("It's out.", minute + 1).reply("The page is right too.", minute + 2)).openAsync();
    const notes = await notesAsync();

    expect([feed.all(".work-copy, .work-stats").length, notes]).toEqual([2, [Resources.noTokensReportedByAnyText]]);
    expect(await copiedAsync()).toBe("It's out.\n\nThe page is right too.");
  });
});
