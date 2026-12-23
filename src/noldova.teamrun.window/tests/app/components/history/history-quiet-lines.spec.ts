/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { TestBed } from "@angular/core/testing";
import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { DetailKind, MessageDetail } from "@noldova/teamrun.protocol";
import { userEvent } from "vitest/browser";

import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SendSteps } from "../../../fixtures/send-steps.fixture";
import { TokenColor } from "../../../fixtures/token-color.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent's system lines", () => {
  let feed: OtherChatsFeed;

  beforeEach(async () => {
    const step = new MessageDetail(0, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b1" }, SampleData.timestamp);
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).from("Bob", "Is it done?", 0).replyWith([step,
      SendSteps.call(1, "teamrun_send_message", { chat_id: "c2", text: "Please check it." }),
      SendSteps.answer(2, 1, JSON.stringify(SendSteps.result("c2", [], []).toJson())), SampleData.detail(3, DetailKind.Text, "It's done."),
      new MessageDetail(4, DetailKind.Note, "Out of usage, so Codex went on.", { source: "sustain" }, SampleData.timestamp),
      new MessageDetail(5, DetailKind.Note, "The hand-offs stopped. Send a message to go on.", { source: "handOff" }, SampleData.timestamp)], 0)
      .own("Thanks.", 1).noted("wentAhead", "Later replies went ahead.", 1);
    await feed.openAsync();
    await Wait.until(() => expect(feed.outline().join(" ")).toContain("It's done."), MarkdownWait.coldImport);
  });

  afterEach(() => feed.release());

  it.each([[ThemeMode.Light, "rgb(114, 114, 114)"], [ThemeMode.Dark, "rgb(136, 136, 136)"]])(
    "draws steps, the line of messages from other chats, its time, a reply's work and times in one gray that reads on the panel, and leaves what a person must read, in %s", (mode, gray) => {
      AppearanceFixture.apply(DefaultTheme.theme, mode);
      const panel = AppearanceFixture.readColor(DefaultTheme.theme, mode, "panel");
      const selectors = ["nol-teamrun-work-line .sent-toggle", "nol-teamrun-work-line .work-time", ".run-toggle", ".nol-message-header .nol-message-time",
        ".nol-message-header .name-text"];
      const colors = selectors.map(t => TokenColor.paint(getComputedStyle(Required.of(feed.all(t)[0])).color));

      expect(colors).toEqual(selectors.map(() => gray));
      expect(AppearanceFixture.contrast(gray, panel)).toBeGreaterThanOrEqual(4.5);
      const texts = [Required.of(feed.all("[data-message-id=m1] .nol-markdown-view")[0]), Required.of(feed.all(".nol-teamrun-waiting-line")[0]),
        Required.of(feed.all(".sustain-note")[0]), Required.of(feed.all(".hand-off-note")[0])];
      expect(texts.map(t => getComputedStyle(t).color))
        .toEqual(["--nol-text", "--nol-text-muted", "--nol-text-muted", "--nol-text-muted"].map(t => TokenColor.read(t, feed.view.element())));
      expect(getComputedStyle(Required.of(texts[3])).borderInlineStartColor).toBe(TokenColor.read("--nol-text-muted", feed.view.element()));
    });

  it("turns a chat's name in a line to the link's colour under the pointer and on keyboard focus only", async () => {
    feed.release();
    TestBed.resetTestingModule();
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).fromWithNote("Alice", "Second.", "Alice's message was cut.", 1);
    await feed.openAsync();
    const name = Required.of(feed.all("nol-teamrun-reply-line .sent-chat")[0]);
    const toggle = Required.of(feed.all("nol-teamrun-reply-line .sent-toggle")[0]);
    const link = TokenColor.read("--nol-link", feed.view.element());
    const rest = getComputedStyle(name).color;
    await userEvent.hover(name);
    await Wait.until(() => expect(getComputedStyle(name).color).toBe(link));
    await userEvent.unhover(name);
    await Wait.until(() => expect(getComputedStyle(name).color).toBe(rest));
    toggle.focus();
    await userEvent.keyboard("{Tab}");

    expect(document.activeElement).toBe(name);
    expect([getComputedStyle(name).color, getComputedStyle(toggle).color]).toEqual([link, rest]);
    expect(rest).not.toBe(link);
  });
});
