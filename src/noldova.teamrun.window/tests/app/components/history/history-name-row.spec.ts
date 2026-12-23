/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";
import { DetailKind, MessageDetail, MessageStatus, SubAgent, SubAgentStatus } from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SizedChat } from "../../../fixtures/sized-chat.fixture";
import { TextSizeCase } from "../../../fixtures/text-size-case.fixture";
import { VisibleText } from "../../../fixtures/visible-text.fixture";
import { WorkingGroup } from "../../../fixtures/working-group.fixture";
import { Resources } from "../../../../src/resources";

class NameRows {
  public static readonly countsScene: string = "only counts of background work";
  public static readonly statusScene: string = "the time worked and a status";
  public static readonly runningScene: string = "a running reply's time and Stop";
  public static readonly scenes: readonly string[] = [NameRows.countsScene, NameRows.statusScene, NameRows.runningScene];
  private static readonly parts: string =
    ".nol-message-author, .nol-message-time, .name-dot, .running-dot, .name-text, .activity-chevron, .header-chip, .nol-teamrun-running-tasks, .cancel";
  private static readonly tasks: readonly JsonObject[] = [
    { kind: "command", name: "Run the unit tests", ending: "exited with code 0", text: "312 passed" },
    { kind: "subAgent", name: "Check the links", ending: "ended as completed", text: "Every link opens." },
    { kind: "command", name: "Build the package", ending: "exited with code 1", text: "The changelog has no entry for this version." }
  ];

  public static async showAsync(feed: OtherChatsFeed, scene: string, width: string): Promise<void> {
    feed.view.element().style.width = width;
    if (scene === NameRows.countsScene)
      await feed.set(Resources.showLastTextOnlySetting, true).own("Get the release ready. Run the checks in the background.", 0)
        .replyWith([SampleData.detail(0, DetailKind.Text, "The checks run in the background.")], 1)
        .tasksEnded(NameRows.tasks, 2, "m1", [SampleData.detail(1, DetailKind.Text, "The tests pass.")]).openAsync();
    else if (scene === NameRows.statusScene)
      await feed.set(Resources.showLastTextOnlySetting, true).own("Start the dev server.", 0)
        .put(1, "m0", [new MessageDetail(0, DetailKind.Note, "TeamRun stopped this reply.", null, OtherChatsFeed.at(0))],
          MessageStatus.Interrupted, 0, "Claude Code \u00b7 Work")
        .openAsync();
    else
      await feed.own("Run the tests.", 0).put(1, "m0", [WorkingGroup.command("Run the tests")], MessageStatus.Running, 0, "Claude Code \u00b7 Work")
        .openAsync();
  }

  public static rowsOf(header: HTMLElement): HTMLElement[][] {
    const shown = [...header.querySelectorAll<HTMLElement>(NameRows.parts)]
      .filter(t => t.checkVisibility({ visibilityProperty: true }) && t.getBoundingClientRect().width > 0);
    const rows: HTMLElement[][] = [];
    for (const part of shown.sort((a, b) => NameRows.middleOf(a) - NameRows.middleOf(b))) {
      const row = rows.at(-1);
      if (!Object.isUndefined(row) && Math.abs(NameRows.middleOf(Required.of(row[0])) - NameRows.middleOf(part)) < 4)
        row.push(part);
      else
        rows.push([part]);
    }
    return rows.map(t => t.sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left));
  }

  private static middleOf(part: HTMLElement): number {
    const box = part.getBoundingClientRect();
    return (box.top + box.bottom) / 2;
  }
}

describe("HistoryComponent with a reply's time worked and status on its name row", () => {
  const row = "[data-message-id=m1] .nol-message-header";
  const worked = Resources.formatWorkedFor(Resources.formatDuration(1_000));
  let feed: OtherChatsFeed;

  beforeEach(() => {
    feed = new OtherChatsFeed();
  });

  afterEach(() => feed.release());

  const shownAsync = async (width: string, status: MessageStatus, isLastTextOnly: boolean): Promise<void> => {
    feed.view.element().style.width = width;
    const note = new MessageDetail(0, DetailKind.Note, "TeamRun stopped this reply.", null, OtherChatsFeed.at(0));
    await feed.set(Resources.showLastTextOnlySetting, isLastTextOnly).own("Start the dev server.", 0).put(1, "m0", [note], status, 0, "Claude Code \u00b7 Work").openAsync();
  };
  const nameText = (): HTMLElement => Required.of(feed.all(`${row} .name-text`)[0]);
  const statusText = (): HTMLElement => Required.of(feed.all(`${row} .header-chip .nol-chip-text`)[0]);
  const middleOf = (selector: string): number => {
    const box = Required.of(feed.all(`${row} ${selector}`)[0]).getBoundingClientRect();
    return (box.top + box.bottom) / 2;
  };
  const isWhole = (part: HTMLElement): boolean => {
    const box = part.getBoundingClientRect();
    return box.width > 0 && part.scrollWidth <= part.clientWidth && box.right <= feed.view.element().getBoundingClientRect().right;
  };

  describe.each([true, false])("with only the last text shown: %s", isLastTextOnly => {
    it.each([MessageStatus.Interrupted, MessageStatus.Cancelled, MessageStatus.Failed].flatMap(status => ["260px", "320px", "374px", "426px", "480px"].map(width => [status, width] as const)))(
      "shows the status %s and the time worked whole in a chat %s wide", async (status, width) => {
        await shownAsync(width, status, isLastTextOnly);
        const [text, chip] = [nameText(), statusText()];

        expect([isWhole(text), isWhole(chip), [worked, Resources.shortWorkOf(worked)].includes(text.textContent)]).toEqual([true, true, true]);
      });

    it("keeps the name, the time, the full time worked and the status on one line in a chat of a normal width", async () => {
      await shownAsync("900px", MessageStatus.Interrupted, isLastTextOnly);
      const [text, chip] = [nameText(), statusText()];
      const middles = [".nol-message-author", ".nol-message-time", ".name-text", ".header-chip"].map(t => Required.of(feed.all(`${row} ${t}`)[0]).getBoundingClientRect())
        .map(t => (t.top + t.bottom) / 2);

      expect([text.textContent, isWhole(text), isWhole(chip)]).toEqual([worked, true, true]);
      expect(Math.max(...middles) - Math.min(...middles)).toBeLessThan(2);
      expect(chip.getBoundingClientRect().left - text.getBoundingClientRect().right).toBeLessThan(120);
    });
  });

  it.each([[true, "BUTTON"], [false, "DIV"]] as const)("puts every text of the name row on one baseline, with only the last text shown: %s", async (isLastTextOnly, parent) => {
    await shownAsync("900px", MessageStatus.Interrupted, isLastTextOnly);
    const text = nameText();
    const baselines = [".nol-message-author", ".nol-message-time", ".name-dot", ".name-text", ".header-chip .nol-chip-text"]
      .map(t => VisibleText.edgesOf(Required.of(feed.all(`${row} ${t}`)[0])).baseline);

    expect(text.closest(".name-work > *")?.tagName).toBe(parent);
    expect(Math.max(...baselines) - Math.min(...baselines)).toBeLessThan(0.05);
  });

  it("centers a status tag and the arrow on the text each belongs to", async () => {
    await shownAsync("900px", MessageStatus.Interrupted, true);

    expect(Math.abs(middleOf(".header-chip") - middleOf(".nol-chip-text"))).toBeLessThan(0.05);
    expect(Math.abs(middleOf(".activity-chevron") - middleOf(".name-text"))).toBeLessThan(0.05);
  });

  it("centers a running reply's green dot on the time it has worked", async () => {
    await feed.own("Run the tests.", 0).put(1, "m0", [WorkingGroup.command("Run the tests")], MessageStatus.Running, 0).openAsync();

    expect(Math.abs(middleOf(".activity-dot") - middleOf(".name-text"))).toBeLessThan(0.05);
  });

  describe.each([true, false])("with only the last text shown: %s, and the status after the last button", isLastTextOnly => {
    const text = SampleData.detail(2, DetailKind.Text, "The build is done.");
    const parts: ReadonlyMap<string, readonly MessageDetail[]> = new Map([["nothing", []], ["a text", [text]], ["a command", [WorkingGroup.testing]],
      ["a command and a text", [WorkingGroup.testing, text]]]);

    it.each([MessageStatus.Failed, MessageStatus.Cancelled, MessageStatus.Interrupted, MessageStatus.AwaitingApproval].flatMap(status => [...parts.keys()]
      .flatMap(part => [true, false].map(hasTokens => [status, part, hasTokens] as const))))(
      "puts the status %s one space-2 after what stands before it, in a reply with %s, its token counts shown: %s", async (status, part, hasTokens) => {
        await feed.set(Resources.showLastTextOnlySetting, isLastTextOnly).set(Resources.showTokenCountsSetting, hasTokens)
          .set(Resources.messageFooterSetting, Resources.messageFooterAlways).own("Build it.", 0).put(1, "m0", Required.of(parts.get(part)), status, 0)
          .measured(12_000, 3_400).openAsync();
        const before = [".nol-message-author", ".nol-message-time", ".name-text", ".activity-chevron", ".nol-message-copy", ".stats-button", ".cancel"]
          .flatMap(t => feed.all(`[data-message-id=m1] ${t}`)).map(t => t.getBoundingClientRect().right);
        const chip = Required.of(feed.all(`${row} .header-chip`)[0]).getBoundingClientRect();

        expect(feed.all("[data-message-id=m1] .stats-button").map(t => t.textContent.includes(" out")))
          .toEqual(status === MessageStatus.AwaitingApproval ? [] : [hasTokens]);
        AppearanceFixture.expectPixels(chip.left - Math.max(...before), AppearanceFixture.measureLook("space-2"));
      });
  });

  it("shows TeamRun's own note that its row holds whole without an arrow, and one with more to say with an arrow that opens the rest", async () => {
    const noted = (text: string): MessageDetail => new MessageDetail(0, DetailKind.Note, text, null, OtherChatsFeed.at(0));
    const whole = `TeamRun stopped this reply because ${"the mode change timed out, ".repeat(8)}as it did before.`;
    const reasons = "TeamRun stopped this reply.\nThe mode change timed out.";
    await feed.set(Resources.showLastTextOnlySetting, false).own("Start the dev server.", 0).put(1, "m0", [noted(whole)], MessageStatus.Interrupted, 0)
      .own("Try it again.", 1).put(3, "m2", [noted(reasons)], MessageStatus.Interrupted, 1).openAsync();
    const toggles = feed.all(".run-toggle");
    await feed.clickAsync("[data-message-id=m3] .run-toggle");

    expect([feed.shownTexts(".run-note"), toggles.map(t => t.closest<HTMLElement>("[data-message-id]")?.dataset["messageId"])]).toEqual([[whole], ["m3"]]);
    expect(feed.all("[data-message-id=m1] :is(.run-chevron, .call)")).toEqual([]);
    expect(feed.all("[data-message-id=m3] .call-body")[0]?.textContent).toContain("The mode change timed out.");
  });

  it("keeps the time of a running reply and its Stop whole beside the name in a narrow chat", async () => {
    feed.view.element().style.width = "320px";
    await feed.own("Run the tests.", 0).put(1, "m0", [WorkingGroup.command("Run the tests")], MessageStatus.Running, 0, "Claude Code \u00b7 Work").openAsync();
    const [text, stop] = [".name-text", ".cancel"].map(t => Required.of(feed.all(`${row} ${t}`)[0]));

    expect([isWhole(Required.of(text)), isWhole(Required.of(stop))]).toEqual([true, true]);
  });

  describe.each([true, false])("with only the last text shown: %s, and an agent still running after the reply ended", isLastTextOnly => {
    it.each(["320px", "374px", "426px", "480px", "640px", "900px"])(
      "keeps Copy, Show stats and Stop whole, each in its own place, in a chat %s wide", async width => {
        const agent = new SubAgent("ta", "Explore", "Read the change files against the notes", null, SubAgentStatus.Running, true, null, null, null);
        const said = SampleData.detail(1, DetailKind.Text,
          "An agent is reading the change files against the notes. I'll list any that are missing when it's back.");
        feed.view.element().style.width = width;
        await feed.set(Resources.showLastTextOnlySetting, isLastTextOnly).set(Resources.messageFooterSetting, Resources.messageFooterAlways)
          .own("Check that every change file has a line in the release notes.", 0)
          .put(1, "m0", [new MessageDetail(0, DetailKind.SubAgent, agent.description, agent.toJson(), OtherChatsFeed.at(0)), said],
            MessageStatus.Completed, 0, "Builder")
          .openAsync();
        const buttons = [".nol-message-copy", ".stats-button", ".cancel"].map(t => Required.of(feed.all(`[data-message-id=m1] ${t}`)[0]));
        const boxes = buttons.map(t => t.getBoundingClientRect()).sort((a, b) => a.left - b.left);

        expect(buttons.map(t => isWhole(t))).toEqual([true, true, true]);
        expect(boxes.slice(1).map((box, index) => box.left - Required.of(boxes[index]).right >= 0)).toEqual([true, true]);
      });
  });

  describe("wrapping its name row", () => {
    it.each([13, 18])("wraps the whole counts label before its last word clips at message size %i", async size => {
      SizedChat.paint(TextSizeCase.default.withMessage(size));
      try {
        await NameRows.showAsync(feed, NameRows.countsScene, "900px");
        const view = feed.view.element();
        const counts = nameText();
        const time = Required.of(feed.all(`${row} .nol-message-time`)[0]);
        const wrapped = (): boolean => counts.getBoundingClientRect().top >= time.getBoundingClientRect().bottom;
        expect(counts.innerText).toBe("2 background commands · 1 sub-agent · 1 failed");
        expect(wrapped()).toBe(false);
        let width = 900;
        while (width > 300 && !wrapped()) {
          width -= 10;
          view.style.width = `${width}px`;
        }
        expect(wrapped()).toBe(true);
        for (let step = width; step <= width + 32; step += 2) {
          view.style.width = `${step}px`;
          await feed.view.settleAsync();
          expect(isWhole(counts), `counts at ${step}px`).toBe(true);
        }
        expect(wrapped()).toBe(false);
      }
      finally {
        SizedChat.paint(TextSizeCase.default);
      }
    });

    it.each(NameRows.scenes.flatMap(scene => ["200px", "260px", "320px", "374px", "426px", "480px", "540px", "640px"].map(width => [scene, width])))(
      "starts every row of a name row with %s at the name's edge and with no separator, in a chat %s wide", async (scene, width) => {
        await NameRows.showAsync(feed, scene, width);
        const header = Required.of(feed.all("[data-message-id=m1] .nol-message-header")[0]);
        const edge = Required.of(header.querySelector(".nol-message-author")).getBoundingClientRect().left;
        const starts = NameRows.rowsOf(header).map(t => Required.of(t[0]));

        expect(starts.map(t => t.matches(".name-dot") || t.textContent.trim().startsWith(Resources.nameWorkDot))).toEqual(starts.map(() => false));
        for (const start of starts)
          AppearanceFixture.expectPixels(start.getBoundingClientRect().left - edge, 0);
      });

    it.each(["320px", "374px", "426px"])("starts a wrapped row at the name's edge in a chat %s wide shown at twice its size", async width => {
      feed.view.element().style.zoom = "2";
      await NameRows.showAsync(feed, NameRows.countsScene, width);
      const header = Required.of(feed.all("[data-message-id=m1] .nol-message-header")[0]);
      const edge = Required.of(header.querySelector(".nol-message-author")).getBoundingClientRect().left;
      const rows = NameRows.rowsOf(header);

      expect(rows.length).toBeGreaterThan(1);
      for (const start of rows.map(t => Required.of(t[0])))
        AppearanceFixture.expectPixels(start.getBoundingClientRect().left - edge, 0);
    });
  });
});
