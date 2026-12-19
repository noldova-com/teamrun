/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";
import { DetailKind, MessageDetail, MessageStatus, ReplyPlan } from "@noldova/teamrun.protocol";
import { ClipboardWriter } from "@noldova/ui.components.angular";
import { ClipboardWriterFixture } from "@noldova/ui.components.angular/testing";

import { Resources } from "../../../../src/resources";
import { JoinedFiles } from "../../../fixtures/joined-files.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { PartShifts } from "../../../fixtures/part-shifts.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SendSteps } from "../../../fixtures/send-steps.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { WatchedPart } from "../../../fixtures/watched-part.fixture";
import { WorkingGroup } from "../../../fixtures/working-group.fixture";

describe("HistoryComponent with Show only a reply's last text on and several replies under one name", () => {
  const at = OtherChatsFeed.at(0);
  const command = (sequence: number, title: string = "Run the tests"): MessageDetail =>
    new MessageDetail(sequence, DetailKind.Command, "> npm test\nPassed.", { tool: "Bash", toolUseId: `${title}${sequence}`, title }, at);
  const text = (sequence: number, words: string): MessageDetail => new MessageDetail(sequence, DetailKind.Text, words, null, at);
  const woken = (name: string, kind: string = "command"): MessageDetail => new MessageDetail(0, DetailKind.Note, "Woken when a task ended.",
    { source: "wakeReceived", wakeTask: { kind, name, ending: "exited with code 0", text: "Passed." } }, at);
  const plan = new MessageDetail(1, DetailKind.Plan, "Plan", new ReplyPlan([], null, "Compare the trails first.", false, false).toJson(), at);
  const image = new MessageDetail(1, DetailKind.Note, "Generated image (completed): trail-map.png", { itemType: "imageGeneration", status: "completed",
    savedPath: "trail-map.png", revisedPrompt: "A trail map", failure: null, imageData: null, mediaType: "image/png", storedPath: "images/m-0.png" }, at);
  const unsent = [SendSteps.call(1, "teamrun_send_message", { chat_id: "c2", text: "Please check it, Ada." }, at),
    new MessageDetail(2, DetailKind.Note, "The chat doesn't exist.", { toolUseId: "tu-1", isError: true }, at)] as const;
  const error = new MessageDetail(1, DetailKind.Error, "One file couldn't be read.", null, at);
  let feed: OtherChatsFeed;

  beforeEach(() => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, true).set(Resources.emptyRepliesSetting, ["."]);
    feed.view.element().style.height = "1400px";
  });

  afterEach(() => feed.release());

  const asked = (): OtherChatsFeed => feed.own("Check the release.", 0)
    .put(1, "m0", [command(0), text(1, "The checks run.")], MessageStatus.Completed, 0);
  const checked = (sequence: number, words: string, status: MessageStatus = MessageStatus.Completed, kind: string = "command"): OtherChatsFeed =>
    feed.put(sequence, "m1", [woken(`Check ${sequence}`, kind), command(1), text(2, words)], status, sequence - 1);
  const shown = (): readonly string[] => feed.all("nol-teamrun-history-message .nol-markdown-paragraph, .reply-error-text, .reply-stopped")
    .filter(t => t.getBoundingClientRect().height > 0).map(t => t.textContent.trim());
  const named = (): readonly string[] => feed.all(".name-work").filter(t => t.getBoundingClientRect().height > 0)
    .map(t => Required.of(t.querySelector(".name-text")).textContent.trim());
  const toggles = (): HTMLElement[] => feed.all(".name-work .activity-toggle").filter(t => t.getBoundingClientRect().height > 0);
  const openAsync = async (index: number = 0): Promise<void> => {
    Required.of(toggles()[index]).click();
    await feed.view.settleAsync();
  };
  const textPart = (words: string): WatchedPart =>
    new WatchedPart(words, () => feed.all(".nol-markdown-paragraph").find(t => t.textContent.trim() === words));

  it("leaves the answer to the person and the last text of ended commands, sub-agents and other chats, and counts them on the name row", async () => {
    asked();
    checked(2, "The links work.");
    checked(3, "The tests pass.");
    checked(4, "The review is clean.", MessageStatus.Completed, "subAgent");
    await feed.from("Ada", "The licence is in.", 4).replyWith([command(0), text(1, "Ada added the licence.")], 4)
      .from("Bob", "Nothing is left.", 5).reply("The release is ready.", 5).openAsync();

    expect(shown()).toEqual(["Check the release.", "The checks run.", "The release is ready."]);
    expect(named()).toEqual(["Worked for 6s · 2 messages from Ada, Bob · 2 background commands · 1 sub-agent"]);
    expect(feed.all("nol-teamrun-work-line .work-open").filter(t => t.getBoundingClientRect().height > 0)).toEqual([]);

    await openAsync();
    expect(shown()).toEqual(["Check the release.", "The checks run.", "The links work.", "The tests pass.", "The review is clean.", "Ada added the licence.",
      "The release is ready."]);
    expect(feed.all("nol-teamrun-work-line .work-open").filter(t => t.getBoundingClientRect().height > 0)).toHaveLength(2);
  });

  it("starts a new name row at the person's next message, whose answer stays too", async () => {
    asked();
    checked(2, "The links work.");
    checked(3, "The tests pass.");
    await feed.own("And the docs?", 3).put(5, "m4", [command(0), text(1, "The docs build.")], MessageStatus.Completed, 4)
      .put(6, "m5", [woken("Check the docs' links"), text(1, "Their links work too.")], MessageStatus.Completed, 5).openAsync();

    expect(shown()).toEqual(["Check the release.", "The checks run.", "The tests pass.", "And the docs?", "The docs build.", "Their links work too."]);
    expect(named()).toEqual(["Worked for 3s · 2 background commands", "Worked for 2s · 1 background command"]);
  });

  const kept = [["a question or a permission", [text(1, "May I?")], true], ["a plan", [plan], false], ["an image", [image], false],
    ["a message that wasn't sent", unsent, false], ["an error", [error], false]] as const;
  const places = [["first", 2], ["middle", 3], ["last", 4]] as const;

  it.each(kept.flatMap(([name, details, isAsked]) => places.map(([place, sequence]) => [name, place, details, isAsked, sequence] as const)))(
    "keeps %s in view as the %s of the later replies", async (_name, _place, details, isAsked, sequence) => {
      asked();
      [2, 3, 4].forEach(t => checked(t, `Check ${t} passed.`));
      feed.put(sequence, "m1", [woken(`Check ${sequence}`), ...details], MessageStatus.Completed, sequence - 1);
      if (isAsked)
        feed.askedBefore(`m${sequence}`);
      await feed.openAsync();
      const hasText = details.some(t => t.kind === DetailKind.Text);
      const result = sequence === 4 && !hasText ? 3 : 4;
      const rows = feed.all("nol-teamrun-history-message").filter(t => t.getBoundingClientRect().height > 1).map(t => t.dataset["messageId"]);

      expect(rows).toEqual(["m0", "m1", ...[2, 3, 4].filter(t => t === sequence || t === result).map(t => `m${t}`)]);
    });

  it("skips a last text that counts as empty, and shows the one before it", async () => {
    asked();
    checked(2, "The links work.");
    await checked(3, ".").openAsync();

    expect(shown()).toEqual(["Check the release.", "The checks run.", "The links work."]);
  });

  it("folds a stopped reply to a background command, and keeps a stopped one to the person", async () => {
    feed.own("Check the release.", 0).put(1, "m0", [command(0), text(1, "I start with the tests.")], MessageStatus.Cancelled, 0);
    checked(2, "The links are half read.", MessageStatus.Cancelled);
    await checked(3, "The tests pass.").openAsync();

    expect(shown()).toEqual(["Check the release.", "I start with the tests.", "The tests pass."]);
  });

  it("starts a name row at a failed reply, so what comes before and after it are two answers", async () => {
    asked();
    checked(2, "The links work.");
    checked(3, "I read the results.", MessageStatus.Failed);
    checked(4, "The tests pass.");
    await checked(5, "The docs build.").openAsync();

    expect(named()).toHaveLength(2);
    expect(shown()).toEqual(["Check the release.", "The checks run.", "The links work.", "I read the results.", "The docs build."]);
  });

  it("copies, adds up and lists the edited files of every folded reply, those in a line included", async () => {
    asked();
    feed.put(2, "m1", [woken("Fix the links"), JoinedFiles.edit("b.ts", "new\n", "add", 1), text(2, "I fixed a link.")], MessageStatus.Completed, 1);
    await feed.from("Ada", "Add the licence.", 2).replyWith([JoinedFiles.edit("c.ts", "new\n", "add", 0), text(1, ".")], 2)
      .from("Bob", "Nothing is left.", 3).reply("The release is ready.", 3).openAsync();
    const writer = TestBed.inject(ClipboardWriter);
    Required.of(feed.all(".nol-message-copy").find(t => t.closest("[data-message-id=m1]"))).click();
    await Wait.until(() => expect(writer instanceof ClipboardWriterFixture ? writer.texts : [])
      .toEqual(["The checks run.\n\nI fixed a link.\n\nThe release is ready."]));

    expect(named()[0]).toContain("Worked for 4s");
    expect(feed.shownTexts("nol-teamrun-edited-files").join(" ")).toContain("2 files");
  });

  it("shows the live step while a reply works, and puts its text in the place of the one before it as it ends", async () => {
    asked();
    await checked(2, "The links work.").openAsync();
    await feed.putAsync(3, "m1", [woken("Check 3"), command(1)], MessageStatus.Running, 9);
    expect(shown()).toEqual(["Check the release.", "The checks run.", "The links work."]);
    expect(feed.all(WorkingGroup.line).filter(t => t.getBoundingClientRect().height > 0)).toHaveLength(1);
    const answer = textPart("The checks run.");
    const shifts = await PartShifts.duringAsync(feed.view, [answer], () =>
      feed.putAsync(3, "m1", [woken("Check 3"), command(1), text(2, "The tests pass.")], MessageStatus.Completed, 9));

    expect(shown()).toEqual(["Check the release.", "The checks run.", "The tests pass."]);
    expect(shifts).toEqual(["The checks run. 0 px"]);
  });

  it("keeps the text someone reads above the chat's end while the next reply ends", async () => {
    feed.view.element().style.height = "200px";
    asked();
    checked(2, Array.from({ length: 24 }, (_, t) => `The link ${t} works.`).join("\n\n"));
    await feed.openAsync();
    await feed.readAsync(".nol-markdown-paragraph", 5, 0);
    const read = textPart("The link 3 works.");
    const shifts = await PartShifts.duringAsync(feed.view, [read], () =>
      feed.putAsync(3, "m1", [woken("Check 3"), command(1), text(2, "The tests pass.")], MessageStatus.Completed, 9));

    expect(shifts).toEqual(["The link 3 works. 0 px"]);
    await feed.scrollToEndAsync();
    expect(shown()).not.toContain("The link 3 works.");
  });

  it("stays open when another reply joins, and closes whole", async () => {
    asked();
    await checked(2, "The links work.").openAsync();
    await openAsync();
    await feed.putAsync(3, "m1", [woken("Check 3"), command(1), text(2, "The tests pass.")], MessageStatus.Completed, 9);

    expect(shown()).toEqual(["Check the release.", "The checks run.", "The links work.", "The tests pass."]);
    expect(feed.shownTexts(".wake-toggle")).toHaveLength(2);
    await openAsync();
    expect(shown()).toEqual(["Check the release.", "The checks run.", "The tests pass."]);
  });

  it("opens the name for a message that a link or Find leads to, in a reply and in a line", async () => {
    asked();
    checked(2, "The links work.");
    checked(3, "The tests pass.");
    await feed.from("Ada", "The licence is in.", 4).reply("The release is ready.", 4).openAsync();
    await feed.showAsync(2, "links");

    expect(toggles().map(t => t.getAttribute("aria-expanded"))).toEqual(["true"]);
    expect(shown()).toContain("The links work.");
    await openAsync();
    expect(shown()).not.toContain("The links work.");
    await feed.showAsync(4, "licence");
    expect(toggles().map(t => t.getAttribute("aria-expanded"))).toEqual(["true"]);
  });

  it("keeps the reading place when the setting changes", async () => {
    feed.view.element().style.height = "220px";
    asked();
    [2, 3, 4, 5, 6, 7].forEach(t => checked(t, `Check ${t} passed.`));
    await feed.own("Thanks.", 8).reply(Array.from({ length: 12 }, (_, t) => `Line ${t}.`).join("\n\n"), 9).openAsync();
    await feed.readAsync("[data-message-id=m9] .nol-markdown-paragraph", 4, 0);
    const placeOf = (): number => feed.view.insideOf(feed.all(".nol-markdown-paragraph").find(t => t.textContent.trim() === "Line 4."));
    const before = placeOf();
    await feed.changeAsync(Resources.showLastTextOnlySetting, false);
    const off = placeOf();
    await feed.changeAsync(Resources.showLastTextOnlySetting, true);

    expect([off - before, placeOf() - before].map(t => Math.round(t))).toEqual([0, 0]);
  });

  it("shortens the time in a narrow chat before it leaves the count out", async () => {
    asked();
    checked(2, "The links work.");
    await checked(3, "The tests pass.").openAsync();
    const seen = new Set<string>();
    for (let width = 560; width >= 200; width -= 12) {
      feed.view.element().style.width = `${width}px`;
      await feed.view.settleAsync();
      seen.add(Required.of(named()[0]));
    }

    expect([...seen]).toEqual(["Worked for 3s · 2 background commands", "3s · 2 background commands", "Worked for 3s", "3s"]);
  });
});
