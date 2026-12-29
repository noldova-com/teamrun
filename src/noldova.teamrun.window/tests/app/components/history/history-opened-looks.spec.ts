/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";
import "@noldova/context.core";
import { DetailKind, MessageDetail, MessageStatus, Resources as ProtocolResources } from "@noldova/teamrun.protocol";
import { ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme, PointerFixture } from "@noldova/ui.components.angular/testing";

import { Resources } from "../../../../src/resources";
import { LineSteps } from "../../../fixtures/line-steps.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OpenedLook } from "../../../fixtures/opened-look.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("HistoryComponent with what its lines open", () => {
  const thought = "The run ended. Its last test passed, so the branch can merge.";
  const steps = (output: string): readonly MessageDetail[] => [new MessageDetail(0, DetailKind.Reasoning, thought, null, OtherChatsFeed.at(2)),
    new MessageDetail(1, DetailKind.Command, `> npm test\n${output}`, { tool: "Bash", toolUseId: "b1" }, OtherChatsFeed.at(2)),
    new MessageDetail(2, DetailKind.Text, "It passed.", null, OtherChatsFeed.at(2))];
  const task = (kind: string, ending: string | null, text: string | null): MessageDetail => new MessageDetail(0, DetailKind.Note, "Woken.",
    { source: "wakeReceived", wakeTask: { kind, name: "Run the tests", ending, text } }, OtherChatsFeed.at(4));
  let feed: OtherChatsFeed;
  const one = (selector: string): HTMLElement => Required.of(feed.all(selector)[0]);
  const openAsync = async (wakes: readonly MessageDetail[], output: string = "3 passed\n0 failed"): Promise<void> => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, true)
      .own("Run the tests.", 1).replyWith(steps(output), 2);
    for (const [index, wake] of wakes.entries())
      feed.own("And then?", 3 + index).replyWith([wake, new MessageDetail(1, DetailKind.Text, "Done.", null, OtherChatsFeed.at(4))], 4 + index);
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".name-work .activity-toggle")).toHaveLength(wakes.length + 1), MarkdownWait.coldImport);
    for (const toggle of feed.all(".name-work .activity-toggle"))
      toggle.click();
    await Wait.until(() => expect(feed.all(".wake-toggle")).toHaveLength(wakes.length));
    await feed.clickAsync(".run-toggle");
    await feed.clickAsync("button.call-row", 0);
    await feed.clickAsync("button.call-row", 1);
    for (const toggle of feed.all(".wake-toggle"))
      toggle.click();
    await feed.view.settleAsync();
    await Wait.until(() => expect(feed.all(".wake-replies")).toHaveLength(wakes.length));
  };

  afterEach(() => {
    feed.release();
    AppearanceFixture.reset();
    TestBed.resetTestingModule();
  });

  it.each([ThemeMode.Light, ThemeMode.Dark])("draws a background command's output as a step's, however the command ended, with several open in a row (%s)",
    async mode => {
    AppearanceFixture.apply(FixtureTheme.theme, mode);
    const output = "3 passed\n0 failed";
    await openAsync(["exited with code 0", "exited with code 1", "was terminated by SIGTERM", null]
      .map(t => task(ProtocolResources.wakeCommandTask, t, output)));
    const step = OpenedLook.ofOutput(one(".calls .raw-output:has(.nol-tool-call-output)"));
    const lines = feed.all(".wake-command");

    expect(lines.map(t => OpenedLook.ofOutput(t))).toEqual(lines.map(() => step));
    expect(lines.map(t => PartReads.one(t, ".nol-tool-call-output").innerText.trim())).toEqual(lines.map(() => output));
    const stepRow = one("button.call-row:has(+ .raw-output)");
    expect(lines.map(t => OpenedLook.drop(Required.of(t.closest("nol-teamrun-wake-line")?.querySelector(".wake-line")), t)))
      .toEqual(lines.map(() => OpenedLook.drop(stepRow, one(".calls .raw-output"))));
  });

  it.each([ThemeMode.Light, ThemeMode.Dark])("gives the icons of an opened entry's steps the icon color, and the text's while the pointer is on their row (%s)", async mode => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).own("Go.", 0).from("Bob", "Hello.", 1).replyWith(LineSteps.timed(LineSteps.longRan, 1), 1).own("Then?", 5);
    await feed.openAsync();
    await feed.clickAsync(".work-open");
    feed.all("button.work-row[aria-expanded=false]").forEach(t => t.click());
    await Wait.until(() => expect(feed.all(".work-body button.call-row")).toHaveLength(2));
    AppearanceFixture.apply(FixtureTheme.theme, mode);
    const colors = (): readonly string[] => feed.all(".work-body .call-glyph").map(t => getComputedStyle(t).color);
    const [still, pointed] = ["icon-color", "text"].map(t => AppearanceFixture.readColor(FixtureTheme.theme, mode, t));
    (await AppearanceFixture.parkPointerAsync()).remove();
    const shown = [colors()];
    for (const row of feed.all(".work-body button.call-row")) {
      await PointerFixture.hoverAsync(row);
      shown.push(colors());
    }
    (await AppearanceFixture.parkPointerAsync()).remove();

    expect(shown).toEqual([[still, still], [pointed, still], [still, pointed]]);
  });

  it("scrolls output of more than ten lines, reached by the keyboard, and starts a failed one at its end", async () => {
    const long = Array.from({ length: 30 }, (_, index) => `line ${String(index + 1)} ${"of the output that runs on ".repeat(12)}`).join("\n");
    await openAsync([task(ProtocolResources.wakeCommandTask, "exited with code 0", long),
      task(ProtocolResources.wakeCommandTask, "exited with code 1", long)], long);
    const areas = feed.all(".wake-command .nol-tool-call-output");
    await Wait.until(() => expect(Required.of(areas[1]).scrollTop).toBeGreaterThan(0));

    expect(areas.map(t => t.scrollHeight > t.clientHeight)).toEqual([true, true]);
    expect(areas.map(t => t.scrollWidth > t.clientWidth)).toEqual([false, false]);
    expect(Required.of(areas[0]).scrollTop).toBe(0);
    expect(areas.map(t => t.tabIndex)).toEqual([one(".calls .nol-tool-call-output").tabIndex, one(".calls .nol-tool-call-output").tabIndex]);
  });

  it("leaves the room under a background command's output that a step's output leaves before the text after it", async () => {
    feed = new OtherChatsFeed()
      .set(Resources.showLastTextOnlySetting, false)
      .own("Run the tests.", 1).replyWith(steps("3 passed").slice(1), 2).own("And then?", 3)
      .replyWith([task(ProtocolResources.wakeCommandTask, "exited with code 0", "3 passed"), new MessageDetail(1, DetailKind.Text, "Done.", null, OtherChatsFeed.at(4))], 4);
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".wake-toggle, .run-toggle")).toHaveLength(2), MarkdownWait.coldImport);
    await feed.clickAsync(".run-toggle");
    await feed.clickAsync(".wake-toggle");
    await Wait.until(() => expect(feed.all(".raw-output .nol-tool-call-output")).toHaveLength(2));

    expect(OpenedLook.room(one(".wake-command"))).toBe(OpenedLook.room(one(".call-body.raw-output")));
  });

  it("offers nothing to open for a command that gave no output", async () => {
    feed = new OtherChatsFeed()
      .set(Resources.showLastTextOnlySetting, false)
      .own("Run it.", 1).replyWith([task(ProtocolResources.wakeCommandTask, "exited with code 0", " \n"),
      new MessageDetail(1, DetailKind.Text, "Done.", null, OtherChatsFeed.at(4))], 4);
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".wake-label")).toHaveLength(1), MarkdownWait.coldImport);

    expect(feed.all(".wake-toggle, .wake-chevron")).toEqual([]);
  });

  it.each([ThemeMode.Light, ThemeMode.Dark])("draws a sub-agent's answer and a lost task as an opened thought, a little further under their line (%s)", async mode => {
    AppearanceFixture.apply(FixtureTheme.theme, mode);
    await openAsync([task(ProtocolResources.wakeSubAgentTask, "completed", "It found three files."),
      task(ProtocolResources.wakeSubAgentTask, null, "It was cut off.")]);
    const target = one(".calls .call-thought");
    const texts = feed.all(".wake-replies .call-thought");
    const row = one("button.call-row:has(+ .call-thought)");

    expect(texts.map(t => OpenedLook.ofText(t))).toEqual(texts.map(() => OpenedLook.ofText(target)));
    const drops = texts.map(t => OpenedLook.drop(Required.of(t.closest("nol-teamrun-wake-line")?.querySelector(".wake-line")), t));
    expect(drops).toEqual(drops.map(() => drops[0]));
    expect(OpenedLook.drop(row, target)).toBeLessThan(Required.of(drops[0]));
    expect(texts.map(t => t.getBoundingClientRect().left > Required.of(t.closest("nol-teamrun-wake-line")).getBoundingClientRect().left + 4))
      .toEqual([true, true]);
  });

  it("draws replies from other chats that came together as one that came alone", async () => {
    feed = new OtherChatsFeed()
      .set(Resources.showLastTextOnlySetting, false)
      .set(Resources.otherChatMessagesSetting, Resources.otherChatMessagesOpen).own("Ask the team.", 0)
      .woken(["Bob"], 1, ["The reply was stopped."]).own("And then?", 3).replyWith([new MessageDetail(0, DetailKind.Note, "Woken.",
        { source: "wakeReceived", wakeEnd: ProtocolResources.wakeLostEnd,
        wakeChatId: "c2", wakeReplies: ["Ann", "Carol"].map(t => ({ name: t, status: MessageStatus.Completed, text: `${t} answers.` })) },
          OtherChatsFeed.at(4)),
      new MessageDetail(1, DetailKind.Text, "Both are done.", null, OtherChatsFeed.at(4))], 4);
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".wake-reply-markdown .nol-markdown-paragraph, nol-teamrun-reply-line .sent-markdown .nol-markdown-paragraph")
      .length).toBe(3),
      MarkdownWait.coldImport);
    const alone = one("nol-teamrun-reply-line .sent-markdown");
    const together = feed.all(".wake-reply-markdown");
    const inset = (text: HTMLElement, line: string): number => text.getBoundingClientRect().left - one(line).getBoundingClientRect().left;

    expect(together.map(t => OpenedLook.ofText(t))).toEqual(together.map(() => OpenedLook.ofText(alone)));
    expect(together.map(t => inset(t, ".wake-line"))).toEqual(together.map(() => inset(alone, "nol-teamrun-reply-line .reply-line")));
  });
});
