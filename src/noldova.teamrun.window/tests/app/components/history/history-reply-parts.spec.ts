/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";
import { Approval, ApprovalKind, ApprovalStatus, ChatRewoundPayload, ContentClip, ContentRange, DetailKind, EventName, MessageDetail, MessageIdParams, MessageSender, MessageStatus, MethodName } from "@noldova/teamrun.protocol";
import { ClipboardWriter, ToolCallStatus } from "@noldova/ui.components.angular";
import { ClipboardWriterFixture } from "@noldova/ui.components.angular/testing";
import { userEvent } from "vitest/browser";

import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import { EditedFilesFixture } from "../../../fixtures/edited-files.fixture";
import type { EarlierRead } from "../../../fixtures/earlier-read.fixture";
import { JoinedFocusCase } from "../../../fixtures/joined-focus-case.fixture";
import { LineSteps } from "../../../fixtures/line-steps.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { FakeClock } from "../../../fixtures/fake-clock.fixture";
import { PointerPath } from "../../../fixtures/pointer-path.fixture";
import { ReplyMoment } from "../../../fixtures/reply-moment.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { WorkingGroup } from "../../../fixtures/working-group.fixture";
import { ClockService } from "../../../../src/app/services/clock.service";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent with one row that speaks for each part of a group of replies", () => {
  const stop = ".cancel, .work-stop";
  const dot = ".name-work .activity-dot, .footer-work .activity-dot, .work-dot, .live-mark";
  const lineTools = [".work-copy", ".work-stats"].map(t => `nol-teamrun-work-line ${t}`);
  const said = (text: string): MessageDetail => SampleData.detail(1, DetailKind.Text, text);
  const stepAt = (minute: number): MessageDetail =>
    new MessageDetail(0, DetailKind.Command, "> npm test\nPassed.", { tool: "Bash", toolUseId: `b${minute}` }, OtherChatsFeed.at(minute));
  let feed: OtherChatsFeed;

  beforeEach(() => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false);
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
  const asking = (sequence: number): Approval => new Approval("ap1", `m${sequence}`, ApprovalKind.Command, "exec", "npm publish", null,
    SampleData.approval.options, ApprovalStatus.Pending, null, SampleData.timestamp, null);
  const tones = (): readonly string[] => {
    const owners = ownersOf(dot);
    return feed.all(dot).map((t, index) => `${owners[index]} ${t.classList.contains("waiting") ? "waits for you" : "works"}`);
  };

  describe.each([true, false])("with only the last text shown: %s", isLastTextOnly => {
    beforeEach(() => feed.set(Resources.showLastTextOnlySetting, isLastTextOnly));

    it.each([["another chat's message", chatLine], ["this chat's own command", commandLine]] as const)(
      "shows the one dot and the one Stop of a running check that each reply under the line of %s starts on that line, or on the name row that folds it, and stops the check from there", async (_, start) => {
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

        expect(seen).toEqual([1, 2, 3].map(() => isLastTextOnly ? [["m1"], ["m1"]] : [["the line"], ["the line"]]));
        expect(await stoppedAsync()).toEqual(["m8"]);
      });

    it.each([
      ["a later reply, on the name row", "m1", 2, "m0", (): OtherChatsFeed => feed.own("Build it.", 0).reply("I build it.", 1)],
      ["a later reply's wake, on the name row once it asks and on a line of its own until then", "m1", 3, "m2", (): OtherChatsFeed => feed.own("Build it.", 0).reply("I build it.", 1).reply("It runs.", 2)],
      ["a reply after a message that still waits, on the name row", "m1", 4, "m0", (): OtherChatsFeed => chatLine().put(3, "m2", [], MessageStatus.Pending, 2)],
      ["a later reply, on the line of another chat's message", "the line", 4, "m0", (): OtherChatsFeed => chatLine().reply("I look.", 3)],
      ["a later reply, on the line of this chat's own command", "the line", 4, "m0", (): OtherChatsFeed => commandLine().reply("I look.", 3)]
    ] as const)("shows that %s, waits for the person only while it asks for permission", async (_, place, sequence, origin, start) => {
      const owner = isLastTextOnly ? "m1" : place;
      const details = [...origin === "m2" ? [WorkingGroup.woke] : [], stepAt(3)];
      const worker = isLastTextOnly ? owner : `m${sequence}`;
      const asked = asking(sequence);
      await start().put(sequence, origin, details, MessageStatus.Running, 3).openAsync();
      const seen = [tones()];
      for (const moment of [new ReplyMoment("asking", sequence, origin, details, MessageStatus.AwaitingApproval, asked),
        new ReplyMoment("answered", sequence, origin, details, MessageStatus.Running, asked.withDecision("yes", SampleData.timestamp))]) {
        await feed.playAsync(moment);
        seen.push(tones());
      }

      expect(seen).toEqual([[origin === "m2" ? "the line works" : `${worker} works`], [`${owner} waits for you`], [`${worker} works`]]);
    });

    it.each([["the name row", "m1", (): OtherChatsFeed => feed.own("Build it.", 0).reply("I build it.", 1)], ["the line", "the line", chatLine]] as const)(
      "shows on %s that an earlier reply waits for the person while a later one runs with the dot on its step, and stops the one that runs", async (_, place, start) => {
        const first = place === "m1" ? 2 : 3;
        const owner = isLastTextOnly ? "m1" : place;
        feed.context.answer(MethodName.ApprovalList, () => [asking(first).toJson()]);
        await start().put(first, "m0", [stepAt(3)], MessageStatus.AwaitingApproval, 3).put(first + 1, "m0", [stepAt(4)], MessageStatus.Running, 4).openAsync();

        expect([tones(), ownersOf(stop)]).toEqual([[`${owner} waits for you`, ...isLastTextOnly ? [] : [`m${first + 1} works`]], [owner]]);
        expect(feed.shownTexts("nol-teamrun-work-line .work-live .work-words")).toEqual(owner === "m1" ? [] : [Resources.workStepEndings[ToolCallStatus.AwaitingPermission]]);
        expect(await stoppedAsync()).toEqual([`m${first + 1}`]);
      });

    it("counts up the time from the first reply's start and the waiting messages of a later running reply on the name row", async () => {
      await feed.own("Build it.", 0).reply("I build it.", 1).put(2, "m0", [stepAt(2)], MessageStatus.Running, 2).from("Bob", "Is it out?", 3)
        .put(4, "m3", [], MessageStatus.Pending, 3).openAsync();
      const clock = TestBed.inject(ClockService);
      const seen: (readonly string[])[] = [];
      for (const minutes of [3, 1]) {
        if (clock instanceof FakeClock)
          clock.advance(minutes * 60_000);
        await feed.view.settleAsync();
        seen.push(feed.shownTexts("[data-message-id=m1] .name-text"));
      }

      expect(seen).toEqual([["Working for 2m 0s"], ["Working for 3m 0s"]]);
      expect([ownersOf(".line-waiting"), feed.shownTexts(".line-waiting, .work-waiting")]).toEqual([["m1"], ["1 waiting from Bob"]]);
    });

    it.each([["the name row", ".stats-button", (): OtherChatsFeed => feed.own("Build it.", 0)],
      ...isLastTextOnly ? [] : [["the line", ".work-stats", (): OtherChatsFeed => feed.own("Build it.", 0).reply("I build it.", 0).from("Bob", "Is it out?", 1)] as const]] as const)(
      "adds up the tokens and the time of every reply of the part in the stats opened from %s, and lists each one", async (_, button, start) => {
        await start().reply("First.", 2).measured(1_000, 20).reply("Second.", 3).measured(2_000, 300).reply("Third.", 4).measured(4_000, 5_000).openAsync();
        Required.of(feed.all(button).at(-1)).click();
        await Wait.until(() => expect(document.querySelector("nol-teamrun-reply-stats")).not.toBeNull());
        const shown = (rows: string): readonly string[] => [...document.querySelectorAll(`nol-teamrun-reply-stats ${rows} .stats-row`)]
          .map(t => [...t.children].map(u => u.textContent.trim()).join(": "));

        expect([shown(".stats-rows"), shown(".stats-replies")]).toEqual([["Tokens in: 7,000", "Tokens out: 5,320", "Time worked: 3s", "Model: gpt-5 \u00b7 high"],
          ["12:02 PM: 1,000 tokens in \u00b7 20 tokens out \u00b7 1s", "12:03 PM: 2,000 tokens in \u00b7 300 tokens out \u00b7 1s",
            "12:04 PM: 4,000 tokens in \u00b7 5,000 tokens out \u00b7 1s"]]);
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

      expect([feed.all(".work-head").length, feed.all(".in-work-line").length, ownersOf(dot), ownersOf(stop)]).toEqual([0, 0, [isLastTextOnly ? "m1" : "m4"], ["m1"]]);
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

  it.each([".work-copy", ".work-open"])("hides the line's buttons once the pointer leaves after a click on %s, and shows them when the keyboard is there", async pressed => {
    await chatLine().put(3, "m0", [stepAt(3), said("First.")], MessageStatus.Completed, 3).openAsync();
    const opacity = (): string => getComputedStyle(Required.of(feed.all(".work-tools")[0])).opacity;
    const button = Required.of(feed.all(pressed)[0]);
    const pointer = new PointerPath();
    const toAsync = (box: DOMRect): Promise<void> => pointer.toAsync(box.left + box.width / 2, box.top + box.height / 2);
    await toAsync(button.getBoundingClientRect());
    await pointer.pressAsync();
    await Wait.until(() => expect(opacity()).toBe("1"));
    await toAsync(Required.of(feed.all("[data-message-id=m0]")[0]).getBoundingClientRect());
    await Wait.until(() => expect(opacity()).toBe("0"));
    const focused = document.activeElement;
    await userEvent.tab();
    await userEvent.tab({ shift: true });
    await Wait.until(() => expect(opacity()).toBe("1"));

    expect([focused, document.activeElement]).toEqual([button, button]);
  });

  it("sends a reply's answer to another chat from under a line of other messages, in its place", async () => {
    const answer = new MessageDetail(1, DetailKind.Text, "It's out.", { replyTo: new MessageSender("c2", "bob", "Bob").toJson() }, OtherChatsFeed.at(3));
    await chatLine().put(3, "m0", [stepAt(3), answer], MessageStatus.Completed, 3).openAsync();
    const own = feed.all("[data-message-id=m3] .sent-line").length;
    await feed.clickAsync(".work-open");

    expect([feed.all("[data-message-id=m3]")[0]?.classList.contains("in-work-line"), own]).toEqual([true, 1]);
    expect(feed.shownTexts(".work-entry .work-text").filter(t => t.includes("Bob")).length).toBe(1);
  });

  it.each([false, true].flatMap(running => ["Copy", "Show stats", "the stats panel"].map(control => new JoinedFocusCase(running, control))))(
    "keeps keyboard focus when joined work changes from running: $running with focus on $control", async ({ running, control }) => {
      const steps = LineSteps.timed(LineSteps.ran, 2);
      feed.set(Resources.emptyRepliesSetting, ["."]).own("Go.", 0).reply("I'll look.", 0).from("Bob", "First.", 1).reply(".", 1)
        .from("Alice", "Second.", 2).put(5, "m4", steps, running ? MessageStatus.Running : MessageStatus.Completed, 2)
        .from("Carol", "Third.", 3).reply("All done.", 3).measured(12_000, 3_400);
      await feed.openAsync();
      const button = (): HTMLElement => Required.of(feed.all(control === "Copy" ? ".work-copy" : ".work-stats")[0]);
      const original = button();
      const expectPosition = (working: boolean): void => {
        const copy = Required.of(feed.all(".work-copy")[0]).getBoundingClientRect();
        const stats = Required.of(feed.all(".work-stats")[0]).getBoundingClientRect();
        expect(copy.right).toBeLessThanOrEqual(stats.left);
        if (working)
          expect(stats.right).toBeLessThanOrEqual(Required.of(feed.all(".work-stop")[0]).getBoundingClientRect().left);
        else {
          const arrow = Required.of(feed.all(".work-head .sent-chevron")[0]).getBoundingClientRect();
          expect(copy.left).toBeCloseTo(arrow.right, 1);
          expect(copy.top + copy.height / 2).toBeCloseTo(arrow.top + arrow.height / 2, 1);
        }
      };
      expectPosition(running);
      original.focus();
      if (control === "the stats panel") {
        await userEvent.keyboard("{Enter}");
        await Wait.until(() => expect(document.querySelector("nol-teamrun-reply-stats")?.contains(document.activeElement)).toBe(true));
      }

      await feed.putAsync(5, "m4", steps, running ? MessageStatus.Completed : MessageStatus.Running, 2);
      expect(feed.all(".work-stop")).toHaveLength(running ? 0 : 1);
      if (control === "the stats panel") {
        await userEvent.keyboard("{Escape}");
        await feed.view.settleAsync();
        await Wait.until(() => expect(document.querySelector("nol-teamrun-reply-stats")).toBeNull());
      }
      expectPosition(!running);
      expect(button() === original).toBe(true);
      expect(document.activeElement === original).toBe(true);
      Required.of(feed.all(".work-open")[0]).focus();
      await Wait.until(() => expect(Object.isNull(original.closest(".work-live"))).toBe(running));
      expect(button() === original).toBe(true);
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

  describe.each([["the name row", "m48", ".stats-button", ".nol-message-copy"], ["the line", "m47", ".work-stats", ".work-copy"]] as const)(
    "after a jump to the start of a part that goes on past the rows read, on %s", (owner, start, stats, copy) => {
      const pageEnd = Resources.messagePageSize;
      const isPast = (read: EarlierRead): boolean => read.before > pageEnd;
      const textsOf = (count: number): readonly string[] => Array.from({ length: count }, (_, index) => `Part ${index + 1}.`);
      const buttonOf = (selector: string): HTMLElement | undefined => feed.all(owner === "the line" ? selector : `[data-message-id=${start}] ${selector}`).at(-1);
      const notes = (): readonly (string | null)[] => [...document.querySelectorAll("nol-teamrun-reply-stats .stats-note")].map(t => t.textContent);
      const jumpAsync = async (count: number, prepare: (all: OtherChatsFeed) => OtherChatsFeed, status: MessageStatus = MessageStatus.Completed): Promise<void> => {
        for (let index = 0; index < 45; index++)
          feed.own(`Before ${index}.`, 0);
        feed.own("Build it.", 0).reply("I build it.", 0);
        if (owner === "the line")
          feed.from("Bob", "Is it out?", 1);
        else
          feed.own("Go on.", 1);
        for (const text of textsOf(count).slice(0, -1))
          feed.reply(text, 2);
        feed.put(47 + count, "m45", [said(`Part ${count}.`)], status, 3);
        for (let index = 0; index < 200; index++)
          feed.own(`After ${index}.`, 4);
        await prepare(feed).openAsync();
        await feed.showAsync(Number(start.slice(1)), owner === "the line" ? "out" : "Part 1.");
        await Wait.until(() => expect(buttonOf(stats)).toBeDefined());
      };
      const openStatsAsync = async (): Promise<void> => {
        Required.of(buttonOf(stats)).click();
        await Wait.until(() => expect(document.querySelector("nol-teamrun-reply-stats")).not.toBeNull());
      };

      it("says that the later replies aren't counted while they're read, and copies and counts them all once they are", async () => {
        await jumpAsync(60, all => all.holdEarlier(isPast));
        Required.of(buttonOf(copy)).click();
        await feed.view.settleAsync();
        const before = [...clipboard().texts];
        await openStatsAsync();
        const waiting = notes();
        await feed.readEarlierAsync();
        await Wait.until(() => expect(clipboard().texts).toHaveLength(1));

        expect([before, waiting.includes(Resources.unreadLaterRepliesNote), notes().includes(Resources.unreadLaterRepliesNote)]).toEqual([[], true, false]);
        expect(clipboard().texts).toEqual([textsOf(60).join("\n\n")]);
        expect(document.querySelectorAll("nol-teamrun-reply-stats .stats-replies .stats-row")).toHaveLength(60);
      });

      it("copies nothing and keeps saying so when the later replies can't be read, then copies them all once they can", async () => {
        await jumpAsync(60, all => all.failEarlier(isPast));
        Required.of(buttonOf(copy)).click();
        await feed.view.settleAsync();
        const failed = [...clipboard().texts];
        await openStatsAsync();
        const waiting = notes();
        feed.allowEarlier();
        Required.of(buttonOf(copy)).click();
        await Wait.until(() => expect(clipboard().texts).toHaveLength(1));

        expect([failed, waiting.includes(Resources.unreadLaterRepliesNote)]).toEqual([[], true]);
        expect(clipboard().texts).toEqual([textsOf(60).join("\n\n")]);
      });

      it("copies every later reply when they come a few at a time", async () => {
        await jumpAsync(120, all => all.shortenLongReads(20));
        Required.of(buttonOf(copy)).click();
        await Wait.until(() => expect(clipboard().texts).toHaveLength(1));

        expect(clipboard().texts).toEqual([textsOf(120).join("\n\n")]);
      });

      it("says that there are more replies than TeamRun reads at once, and counts and copies only the first ones", async () => {
        const count = Resources.historyHeldRows + 200;
        await jumpAsync(count, all => all.tallRows().fillLaterReads());
        await openStatsAsync();
        await Wait.until(() => expect(notes()).toContain(Resources.tooManyRepliesNote));
        const counted = document.querySelectorAll("nol-teamrun-reply-stats .stats-replies .stats-row").length;
        Required.of(buttonOf(copy)).click();
        await Wait.until(() => expect(clipboard().texts).toHaveLength(1));
        const copied = clipboard().texts.join().split("\n\n");

        expect(copied).toEqual(textsOf(copied.length));
        expect(counted).toBe(copied.length);
        expect(copied.length).toBeGreaterThanOrEqual(Resources.joinedRepliesReach);
        expect(copied.length).toBeLessThan(count);
      });

      it("copies nothing once the later replies show that the last one still runs", async () => {
        await jumpAsync(60, all => all.holdEarlier(isPast), MessageStatus.Running);
        Required.of(buttonOf(copy)).click();
        await feed.readEarlierAsync();
        await Wait.until(() => expect(buttonOf(copy)).toBeUndefined());

        expect([clipboard().texts, buttonOf(stats)]).toEqual([[], undefined]);
      });
    });

  it("says that the replies before and after aren't counted while both are read", async () => {
    feed.own("Build it.", 0);
    for (let index = 1; index <= 160; index++)
      feed.reply(`Part ${index}.`, index / 10);
    for (let index = 0; index < 200; index++)
      feed.own(`After ${index}.`, 20);
    await feed.holdEarlier(t => t.start !== 50 || t.before !== 100).openAsync();
    await feed.showAsync(50, "Part 50.");
    await Wait.until(() => expect(feed.all("[data-message-id=m50] .stats-button")).toHaveLength(1));
    await feed.clickAsync("[data-message-id=m50] .stats-button");
    await Wait.until(() => expect(document.querySelector("nol-teamrun-reply-stats")).not.toBeNull());

    expect([...document.querySelectorAll("nol-teamrun-reply-stats .stats-note")].map(t => t.textContent)).toContain(Resources.unreadRepliesAroundNote);
  });

  it.each([["reply is", 3, 1], ["message and reply are", 2, 0]] as const)("copies nothing from a line whose %s removed while the rest of the reply's text loads", async (_, from, lines) => {
    const whole = "It's out. ".repeat(50);
    const cut = new MessageDetail(1, DetailKind.Text, "It's out.", null, SampleData.timestamp, null, [new ContentClip(ContentClip.pathOf(["text"]), whole.length)]);
    const rest = new DeferredResponse();
    feed.context.answer(MethodName.MessageContentRead, () => rest.promise);
    await chatLine().replyWith([cut], 3).openAsync();
    Required.of(feed.all(".work-copy").at(-1)).click();
    feed.context.emit(EventName.ChatRewound, new ChatRewoundPayload("c1", from).toJson());
    await feed.view.settleAsync();
    rest.resolve(new ContentRange(whole, whole.length, true).toJson());
    await feed.view.settleAsync();

    expect([feed.all("nol-teamrun-work-line").length, feed.all(".work-copy").length, clipboard().texts]).toEqual([lines, 0, []]);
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
      const stats = Required.of(feed.all(".work-stats").at(-1));
      const top = stats.getBoundingClientRect().top;
      await feed.scrollByAsync(40);

      expect(stats.getBoundingClientRect().top).toBeCloseTo(top, 1);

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
