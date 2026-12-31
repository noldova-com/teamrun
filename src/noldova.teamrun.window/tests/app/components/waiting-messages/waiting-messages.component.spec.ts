/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import {
  AttachmentInput,
  EventName,
  MessageDelivery,
  MessageSendParams,
  MessageStatus,
  MethodName,
  SteerHold,
  WaitingMessage,
  WaitingNotice,
  WaitingNoticeKind
} from "@noldova/teamrun.protocol";
import { ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";
import { userEvent } from "vitest/browser";

import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { Resources } from "../../../../src/resources";
import { AccessibilityFixture } from "../../../fixtures/accessibility.fixture";
import { BubbleGap } from "../../../fixtures/bubble-gap.fixture";
import { EmulatedMediaFixture } from "../../../fixtures/emulated-media.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { FocusRing } from "../../../fixtures/focus-ring.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { PointedRow } from "../../../fixtures/pointed-row.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SizedChat } from "../../../fixtures/sized-chat.fixture";
import { TextCover } from "../../../fixtures/text-cover.fixture";
import { TextSizeCase } from "../../../fixtures/text-size-case.fixture";
import { WaitingMessagesFixture as Waiting } from "../../../fixtures/waiting-messages.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("WaitingMessagesComponent", () => {
  let context: FakeWindowPartContext;
  let list: Waiting;
  const file = new AttachmentInput("notes.txt", "text/plain", "YQ==", null);

  beforeEach(() => {
    document.documentElement.style.setProperty(Resources.columnWidthProperty, `${Resources.columnWidth}rem`);
    context = SampleData.createContext();
    list = new Waiting(context);
  });

  afterEach(() => {
    AppearanceFixture.reset();
    ChatStoreService.release(context);
    document.documentElement.style.removeProperty(Resources.columnWidthProperty);
  });

  it("says what ended while agents are stopped and waits for Resume, for its own chat only, until nothing waits", async () => {
    await list.renderAsync();
    expect(list.root.querySelector(".nol-teamrun-waiting-notices")).toBeNull();

    await list.noticeAsync("c2", new WaitingNotice("n0", WaitingNoticeKind.Command, "Elsewhere"));
    expect(list.notices).toEqual([]);

    await list.noticeAsync("c1", new WaitingNotice("n1", WaitingNoticeKind.Command, "Run the tests"), new WaitingNotice("n2", WaitingNoticeKind.Command, null),
      new WaitingNotice("n3", WaitingNoticeKind.SubAgent, "Explore"), new WaitingNotice("n4", WaitingNoticeKind.Chat, "Docs"),
      new WaitingNotice("n5", WaitingNoticeKind.Chat, null), new WaitingNotice("n6", WaitingNoticeKind.Unreached, "Alice"),
      new WaitingNotice("n7", WaitingNoticeKind.Unreached, null));
    expect(list.notices).toEqual(["Background task \"Run the tests\" ended · Waits for Resume", "Background task ended · Waits for Resume",
      "Sub-agent \"Explore\" ended · Waits for Resume", "The work in \"Docs\" ended · Waits for Resume",
      "The work in another chat ended · Waits for Resume", "A message didn't reach Alice · Waits for Resume", "A message reached no one · Waits for Resume"]);
    expect(list.root.querySelector(".nol-teamrun-waiting-notices")?.getAttribute("aria-label")).toBe(Resources.waitingNoticesLabel);
    expect(list.section).toBeNull();

    await list.noticeAsync("c1");
    expect(list.notices).toEqual([]);
  });

  it("draws what waits for Resume as rows of the kit's height and gap, and a long one as high as its lines", async () => {
    AppearanceFixture.apply();
    await list.renderAsync();
    list.root.style.display = "block";
    list.root.style.width = "560px";
    await list.noticeAsync("c1", new WaitingNotice("n1", WaitingNoticeKind.Command, "Run the tests"), new WaitingNotice("n2", WaitingNoticeKind.SubAgent, "Explore"),
      new WaitingNotice("n3", WaitingNoticeKind.Chat, "Read every page ".repeat(12).trim()), new WaitingNotice("n4", WaitingNoticeKind.Chat, "Docs"));
    const height = AppearanceFixture.measureLook("row-height");
    const gap = AppearanceFixture.measureLook("row-gap");

    const rows = [...list.root.querySelectorAll(".nol-teamrun-waiting-notice")].map(t => t.getBoundingClientRect());
    const [line = 0, , long = 0] = [...list.root.querySelectorAll(".nol-teamrun-waiting-notice .nol-teamrun-note-line-text")].map(t => t.getBoundingClientRect().height);

    expect([height > line, gap > 0, long > line]).toEqual([true, true, true]);
    expect(rows.map(t => t.height)).toEqual([height, height, long + height - line, height]);
    expect(rows.slice(1).map((t, index) => t.top - (rows[index]?.bottom ?? 0))).toEqual([gap, gap, gap]);
  });

  it("moves, hides and covers nothing in a row under the pointer", async () => {
    PointedRow.applyLook();
    await list.renderAsync();
    await list.listAsync("c1", Waiting.waiting("w1", "look again"), Waiting.waiting("w2", "then the map", MessageDelivery.Queue, [file]));
    await Wait.until(() => expect(list.bubbles.map(t => t.querySelector(".nol-message-content")?.textContent?.trim())).toEqual(["look again", "then the map"]), MarkdownWait.coldImport);

    for (const row of list.rows)
      expect(await PointedRow.changesAsync(row)).toEqual([]);
  });

  it("shows nothing until a message waits, then each one as your bubble with its whole text, or its file count in plain text when it has only files, its other files and Waiting under it, for its own chat only", async () => {
    await list.renderAsync();
    expect(list.section).toBeNull();

    await list.listAsync("c1", Waiting.waiting("w1", "\n  look again  \nand the docs"), Waiting.waiting("w2", "", MessageDelivery.Steer, [file, file]),
      Waiting.waiting("w3", "then the map", MessageDelivery.Queue, [file]));
    expect([list.section?.getAttribute("aria-label"), list.section?.querySelector("h2")]).toEqual([Resources.waitingMessagesLabel, null]);
    expect(list.bubbles.map(t => [t.querySelector(".nol-message-author"), t.querySelectorAll(".nol-message-avatar").length]))
      .toEqual([[null, 0], [null, 0], [null, 0]]);
    await Wait.until(() => expect(list.bubbles.map(t => t.querySelector(".nol-message-content")?.textContent?.replace(/\s+/g, " ").trim() ?? ""))
      .toEqual(["look again and the docs", "2 files", "then the map"]), MarkdownWait.coldImport);
    expect(list.bubbles.map(t => [t.querySelector(".nol-message-content em, .nol-message-content i"),
      getComputedStyle(Waiting.present(t.querySelector(".nol-message-content p"))).fontStyle])).toEqual([[null, "normal"], [null, "normal"], [null, "normal"]]);
    expect(list.bubbles.map(t => [t.querySelector(".nol-message-footer"), t.querySelector(".nol-message-copy")]))
      .toEqual([[null, null], [null, null], [null, null]]);
    expect(list.partsOf(".nol-teamrun-waiting-files")).toEqual([undefined, undefined, "1 file"]);
    expect(list.states.map(t => [t.textContent?.trim(), t.getAttribute("tabindex"), t.getAttribute("role")]))
      .toEqual([[Resources.waitingTurnWord, "0", null], [Resources.waitingTurnWord, "0", null], [Resources.waitingTurnWord, "0", null]]);
    expect(list.rows.map(t => t.querySelector(".nol-teamrun-waiting-menu")?.getAttribute("aria-label")))
      .toEqual([Resources.formatWaitingMenu("look again"), Resources.formatWaitingMenu("2 files"), Resources.formatWaitingMenu("then the map")]);
    expect(list.root.querySelector("nol-chip")).toBeNull();

    await list.listAsync("c2", new WaitingMessage("w9", MessageDelivery.Queue, new MessageSendParams("c2", "elsewhere", SampleData.provenance.requested, "a1"),
      SampleData.timestamp));
    expect(list.rows).toHaveLength(3);
    list.fixture.componentRef.setInput("chatId", null);
    await list.fixture.whenStable();
    expect(list.section).toBeNull();
  });

  describe.each([["wide", 900], ["narrow", 360]])("in a %s chat", (_, width) => {
    afterEach(() => AppearanceFixture.reset());

    it.each([
      ["one line", "Skip the slow tests.", ThemeMode.Light], ["one line", "Skip the slow tests.", ThemeMode.Dark],
      ["many lines", "Skip the slow tests, then list every failure. ".repeat(12), ThemeMode.Light],
      ["many lines", "Skip the slow tests, then list every failure. ".repeat(12), ThemeMode.Dark]
    ])("puts a waiting message's button under its box in the row of Waiting, over no text, with %s: %s, %s", async (_lines, text, mode) => {
      AppearanceFixture.apply(FixtureTheme.theme, mode);
      await list.renderAsync();
      list.root.style.width = `${width}px`;
      await list.listAsync("c1", Waiting.waiting("w1", text), Waiting.waiting("w2", text, MessageDelivery.Steer));
      await Wait.until(() => expect(list.bubbles.map(t => t.querySelector(".nol-markdown-view")?.textContent?.trim())).toEqual([text.trim(), text.trim()]),
        MarkdownWait.coldImport);
      const texts = list.bubbles.map(t => Waiting.present(t.querySelector(".nol-markdown-view")));
      const buttons = [...list.root.querySelectorAll(".nol-teamrun-waiting-menu")];

      expect(texts.map(t => TextCover.lineCountOf(t) > 1)).toEqual([text.length > 40, text.length > 40]);
      expect(buttons).toHaveLength(2);
      expect(buttons.map((t, index) => TextCover.isUnder(t, Waiting.present(list.bubbles[index]?.querySelector(".nol-message-content"))))).toEqual([true, true]);
      expect(buttons.map((t, index) => TextCover.areInOneRow([t, Waiting.present(list.states[index])]))).toEqual([true, true]);
      expect(TextCover.of(buttons, texts)).toEqual([]);
    });
  });

  it.each([13, 18].flatMap(size => [ThemeMode.Light, ThemeMode.Dark].flatMap(mode => [null, "Not sent."].map(failure => ({ size, mode, failure })))))(
    "keeps the small space between each box and its button's fill, and the next message in its place, with text of $size and the failure $failure: $mode",
    async ({ size, mode, failure }) => {
      onTestFinished(() => SizedChat.paint(TextSizeCase.default));
      AppearanceFixture.apply(FixtureTheme.theme, mode);
      SizedChat.paint(TextSizeCase.default.withMessage(size));
      await list.renderAsync();
      list.root.style.width = "900px";
      await list.listAsync("c1", ...["one", "two", "three"].map(t => Waiting.waiting(t, t, MessageDelivery.Queue, [], failure)));
      await Wait.until(() => expect(list.bubbles.map(t => t.querySelector(".nol-markdown-view")?.textContent?.trim())).toEqual(["one", "two", "three"]),
        MarkdownWait.coldImport);
      const boxes = list.bubbles.map(t => Waiting.present(t.querySelector(".nol-message-content")));
      const section = Waiting.present(list.section);
      const gap = BubbleGap.lengthIn(section, "var(--nol-space-1)");
      const step = BubbleGap.lengthIn(section, "calc(var(--nol-icon-button-target) + var(--nol-message-sender-gap))");

      expect([getComputedStyle(Waiting.present(boxes[0])).fontSize, getComputedStyle(document.documentElement).colorScheme]).toEqual([`${size}px`, mode.toLowerCase()]);
      expect(gap).toBeGreaterThan(2);
      for (const [index, box] of boxes.entries())
        AppearanceFixture.expectPixels(BubbleGap.of(box, Waiting.present(list.rows[index]?.querySelector(".nol-teamrun-waiting-menu"))), gap);
      for (const [index, box] of boxes.slice(1).entries())
        AppearanceFixture.expectPixels(Waiting.box(box).top - Waiting.box(boxes[index]).bottom, step);
      expect(section.scrollHeight).toBe(section.clientHeight);
    });

  it("names a message's way in Waiting's tooltip, or why a Steer message waits while the reply's provider can't steer, until the reply ends, and shows a failure in its place", async () => {
    context.answer(MethodName.ProviderKindList, () => [Waiting.steerless.toJson(), SampleData.claude.toJson()]);
    await list.renderAsync();
    await list.listAsync("c1", Waiting.waiting("w1", "look again", MessageDelivery.Steer), Waiting.waiting("w2", "then the docs"),
      Waiting.waiting("w3", "wrong file", MessageDelivery.StopAndSend, [], "The provider is gone."));
    const steer = "Waits for the reply to end. Codex can't read a message during its reply: its agent reads a message only between replies.";

    await Wait.until(() => expect(list.states.map(t => Waiting.describedBy(t))).toEqual([steer, "Queue", ""]));
    expect(list.states.map(t => [t.textContent?.trim(), t.getAttribute("role"), t.classList.contains("failed"), t.hasAttribute("tabindex")]))
      .toEqual([[Resources.waitingTurnWord, null, false, true], [Resources.waitingTurnWord, null, false, true],
        ["The provider is gone.", "status", true, false]]);
    const first = Waiting.present(list.states[0]);
    try {
      Waiting.present(list.rows[0]?.querySelector<HTMLElement>(".nol-teamrun-waiting-menu")).focus();
      await userEvent.tab();
      expect(document.activeElement).toBe(first);
      await Wait.until(() => expect(Waiting.tooltip).toBe(steer));
    } finally {
      first.blur();
    }

    context.emit(EventName.MessageUpdated, SampleData.withStatus(SampleData.reply, MessageStatus.Completed).toJson());
    await Wait.until(() => expect(list.states.map(t => Waiting.describedBy(t))).toEqual(["Steer", "Queue", ""]));
  });

  it("says why a Steer message still waits while the reply's provider takes one at other times, by the provider's name", async () => {
    await list.renderAsync();
    const steered = Waiting.waiting("w1", "look again", MessageDelivery.Steer);
    const name = ChatStoreService.of(context).kinds().find(t => t.id === ChatStoreService.of(context).runningReplyOf("c1")?.provenance?.requested.kind)?.displayName;
    await list.listAsync("c1", steered.withHold(SteerHold.Tool), steered.withHold(SteerHold.Question), steered.withHold(SteerHold.ReplyEnd), steered);

    await Wait.until(() => expect(list.states.map(t => Waiting.describedBy(t))).toEqual([`Waits until ${name} uses a tool or the reply ends.`,
      "Waits until the question is answered.", `Waits for the reply to end. This version of ${name} can't read a message during its reply.`, "Steer"]));
    context.emit(EventName.MessageUpdated, SampleData.withStatus(SampleData.reply, MessageStatus.Completed).toJson());
    await Wait.until(() => expect(Waiting.describedBy(Waiting.present(list.states[0]))).toBe("Waits until the teammate uses a tool or the reply ends."));
  });

  it("offers Edit, Send now and then Remove past a divider, sends or removes the one asked, and offers Edit only while it may", async () => {
    context.answer(MethodName.WaitingMessageSendNow, () => null).answer(MethodName.WaitingMessageRemove, () => null);
    await list.renderAsync();
    await list.listAsync("c1", Waiting.waiting("w1", "look again"), Waiting.waiting("w2", "then the docs"));
    const edits: string[] = [];
    list.fixture.componentInstance.edit.subscribe(t => edits.push(t.id));

    await list.menuOfAsync(0);
    const menu = Waiting.present([...document.querySelectorAll("nol-menu")].at(-1));
    expect([...menu.querySelectorAll("button[nol-menu-item], nol-menu-separator")]
      .map(t => t.querySelector(".nol-menu-item-label")?.textContent?.trim() ?? t.localName))
      .toEqual([Resources.editWaitingLabel, Resources.sendWaitingNowLabel, "nol-menu-separator", Resources.removeWaitingLabel]);
    expect(menu.getAttribute("aria-label")).toBe(Resources.formatWaitingMenu("look again"));
    await list.clickAsync(Waiting.action("send-now"));
    expect(list.idOf(MethodName.WaitingMessageSendNow)).toBe("w1");

    await list.menuOfAsync(1);
    await list.clickAsync(Waiting.action("remove"));
    expect(list.idOf(MethodName.WaitingMessageRemove)).toBe("w2");

    await list.menuOfAsync(1);
    await list.clickAsync(Waiting.action("edit"));
    expect(edits).toEqual(["w2"]);
    list.fixture.componentRef.setInput("editable", false);
    await list.fixture.whenStable();
    await list.menuOfAsync(0);
    expect(Waiting.action("edit").getAttribute("aria-disabled")).toBe("true");
  });

  it("shows the menu button of only the row under the pointer once another row's menu is closed with the mouse, and of the row the keyboard is in", async () => {
    PointedRow.applyLook();
    await list.renderAsync();
    await list.listAsync("c1", Waiting.waiting("w1", "look again"), Waiting.waiting("w2", "then the docs"));
    const buttons = list.rows.map(t => Waiting.present(t.querySelector<HTMLButtonElement>(".nol-teamrun-waiting-menu")));
    const [pressed, other] = [Waiting.present(buttons[0]), Waiting.present(buttons[1])];
    const shown = (): string[] => buttons.map(t => getComputedStyle(t).opacity);

    await userEvent.click(pressed);
    await Wait.until(() => expect(document.querySelector("nol-menu")).not.toBeNull());
    const open = shown();
    await userEvent.click(pressed);
    await Wait.until(() => expect(document.querySelector("nol-menu")).toBeNull());
    await userEvent.hover(other);
    await Wait.until(() => expect(shown()).toEqual(["0", "1"]));
    const focused = document.activeElement;
    await userEvent.tab();
    await userEvent.tab({ shift: true });

    expect([open, focused]).toEqual([["1", "0"], pressed]);
    expect([shown(), document.activeElement]).toEqual([["1", "1"], pressed]);
  });

  it("offers nothing for a message that is being sent, also in a menu that was open, says so in Waiting's tooltip, and moves nothing in its row", async () => {
    PointedRow.applyLook();
    await list.renderAsync();
    const first = Waiting.waiting("w1", "look again", MessageDelivery.Steer);
    await list.listAsync("c1", first, Waiting.waiting("w2", "then the docs"));
    await Wait.until(() => expect(list.bubbles.map(t => t.querySelector(".nol-message-content")?.textContent?.trim())).toEqual(["look again", "then the docs"]),
      MarkdownWait.coldImport);
    const actions = (): boolean[] => ["edit", "send-now", "remove"].map(t => Waiting.action(t).getAttribute("aria-disabled") === "true");
    const menus = (): boolean[] => list.rows.map(t => Waiting.present(t.querySelector<HTMLButtonElement>(".nol-teamrun-waiting-menu")).disabled);
    const places = (): string[] => [...list.root.querySelectorAll(".nol-teamrun-waiting-row, .nol-teamrun-waiting-row *")]
      .map(t => JSON.stringify(Waiting.box(t)));
    await list.menuOfAsync(0);
    const before = [actions(), menus(), places()];

    await list.listAsync("c1", first.withGoing(), Waiting.waiting("w2", "then the docs"));
    const open = actions();
    await list.clickAsync(Waiting.action("remove"));
    await userEvent.keyboard("{Escape}");
    await userEvent.hover(Waiting.present(list.states[0]));
    await Wait.until(() => expect(Waiting.tooltip).toBe(Resources.waitingGoingNote));

    expect(before.slice(0, 2)).toEqual([[false, false, false], [false, false]]);
    expect([open, menus()]).toEqual([[true, true, true], [true, false]]);
    expect(places()).toEqual(before[2]);
    expect(context.count(MethodName.WaitingMessageRemove)).toBe(0);
  });

  it("offers no Edit for a message whose text the runtime clipped, since saving its preview would lose the rest, but still Send now and Remove", async () => {
    await list.renderAsync();
    const clipped = WaitingMessage.fromJson({ ...Waiting.waiting("w1", "x".repeat(4_096)).toJson(),
      clips: [{ path: "$.\"message\".\"text\"", length: 300_000 }] });
    await list.listAsync("c1", clipped);

    await list.menuOfAsync(0);

    expect(["edit", "send-now", "remove"].map(t => Waiting.action(t).getAttribute("aria-disabled") === "true")).toEqual([true, false, false]);
  });

  describe.each([
    { look: "the fixture theme", mode: ThemeMode.Light, forcedColors: "none" },
    { look: "dark", mode: ThemeMode.Dark, forcedColors: "none" },
    { look: "forced colors", mode: ThemeMode.Light, forcedColors: "active" }
  ])("in $look", ({ mode, forcedColors }) => {
    beforeAll(() => EmulatedMediaFixture.emulateAsync("forced-colors", forcedColors));

    beforeEach(() => AppearanceFixture.apply(FixtureTheme.theme, mode));

    afterEach(() => AppearanceFixture.reset());

    afterAll(() => EmulatedMediaFixture.resetAsync());

    it.each([20, 70])("keeps each bubble within the composer's width at %srem, with its foot under it: files at the start, then the menu and Waiting at the end", async width => {
      await list.renderAsync();
      list.root.style.width = `${AppearanceFixture.toPixels(width)}px`;
      await list.listAsync("c1", Waiting.waiting("w1", "look again ".repeat(40), MessageDelivery.Steer, [file]));
      const row = Waiting.present(list.rows[0]);
      const [bubble, foot, files, menu, state] = ["nol-message", ".nol-teamrun-waiting-foot", ".nol-teamrun-waiting-files", ".nol-teamrun-waiting-menu",
        ".nol-teamrun-waiting-state"].map(t => Waiting.box(row.querySelector(t)));
      const box = Waiting.contentOf(list.section);

      AppearanceFixture.expectPixels(box.width, Math.min(AppearanceFixture.toPixels(width), AppearanceFixture.toPixels(Resources.columnWidth)));
      AppearanceFixture.expectPixels(box.left - Waiting.box(list.root).left, (Waiting.box(list.root).width - box.width) / 2);
      expect(Waiting.gutterInsetOf(list.section)).toBe(0);
      expect([Waiting.present(bubble).left >= box.left - 0.5, Waiting.present(bubble).right <= box.right + 0.5]).toEqual([true, true]);
      AppearanceFixture.expectPixels(Waiting.present(foot).top, Waiting.present(bubble).bottom);
      AppearanceFixture.expectPixels(Waiting.present(files).left, box.left);
      AppearanceFixture.expectPixels(Waiting.present(state).right, box.right);
      AppearanceFixture.expectPixels(Waiting.present(menu).right, Waiting.present(state).left - Waiting.space(1));
      for (const part of [files, menu, state])
        expect(Math.abs(Waiting.middle(Waiting.present(part)) - Waiting.middle(Waiting.present(menu)))).toBeLessThan(1);
      expect(Waiting.present(foot).height).toBeGreaterThanOrEqual(Waiting.present(menu).height - 0.5);
    });

    it("hides a row's menu until the row is hovered or holds focus", async () => {
      await list.renderAsync();
      await list.listAsync("c1", Waiting.waiting("w1", "look again"), Waiting.waiting("w2", "then the docs"));
      const menus = list.rows.map(t => Waiting.present(t.querySelector<HTMLElement>(".nol-teamrun-waiting-menu")));
      expect(menus.map(t => getComputedStyle(t).opacity)).toEqual(["0", "0"]);
      try {
        await userEvent.hover(Waiting.present(list.rows[1]));
        await Wait.until(() => expect(menus.map(t => getComputedStyle(t).opacity)).toEqual(["0", "1"]));
        await userEvent.unhover(Waiting.present(list.rows[1]));
        Waiting.present(menus[0]).focus();
        await Wait.until(() => expect(menus.map(t => getComputedStyle(t).opacity)).toEqual(["1", "0"]));
      } finally {
        Waiting.present(menus[0]).blur();
      }
    });

    it("scrolls the list once it passes 40% of the window's height", async () => {
      await list.renderAsync();
      await list.listAsync("c1", ...Array.from({ length: 30 }, (_, i) => Waiting.waiting(`w${i}`, `message ${i}`)));
      const section = Waiting.present(list.section);
      AppearanceFixture.expectPixels(section.getBoundingClientRect().height + Number.parseFloat(getComputedStyle(section).marginTop), window.innerHeight * 0.4);
      expect(section.scrollHeight).toBeGreaterThan(section.clientHeight);
    });

    it("lifts a row whose menu or Waiting takes keyboard focus above the list's bottom strip while more rows wait below, and lets no click through the strip",
      async () => {
        await list.renderAsync();
        await list.listAsync("c1", ...Array.from({ length: 30 }, (_, i) => Waiting.waiting(`w${i}`, `message ${i}`)));
        const section = Waiting.present(list.section);
        const strip = Math.max(AppearanceFixture.measureLook("icon-button-target"), AppearanceFixture.measureLook("button-height"));
        const row = Waiting.present(list.rows[5]);
        const parts = [".nol-teamrun-waiting-menu", ".nol-teamrun-waiting-state"].map(t => Waiting.present(row.querySelector<HTMLElement>(t)));
        const bottom = (): number => Waiting.box(section).top + section.clientTop + section.clientHeight;
        section.scrollTop += Waiting.box(row.querySelector(".nol-teamrun-waiting-foot")).bottom - bottom();
        await AccessibilityFixture.framesAsync(2);
        const hidden = Waiting.box(parts[1]);
        const covering = document.elementFromPoint(hidden.left + hidden.width / 2, hidden.top + hidden.height / 2);
        Waiting.present(list.states[4]).focus();
        const shown: [boolean, boolean][] = [];
        try {
          for (const part of parts) {
            await userEvent.tab();
            await Wait.until(() => expect(document.activeElement).toBe(part));
            await Wait.until(() => expect(Waiting.box(part).bottom).toBeLessThanOrEqual(bottom() - strip + 0.5));
            const box = Waiting.box(part);
            shown.push([section.scrollTop + section.clientHeight < section.scrollHeight - 0.5,
              part.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2))]);
          }
        } finally {
          parts.forEach(t => t.blur());
        }

        expect([covering === section, covering?.closest("button")]).toEqual([true, null]);
        expect(shown).toEqual([[true, true], [true, true]]);
      });

    it("rings Waiting inside its own box and clear of its text, the accent one border wide or Highlight two wide under forced colors, so the list's clipped edge cuts none of it",
      async () => {
        await list.renderAsync();
        await list.listAsync("c1", Waiting.waiting("w1", "wrong file"));
        const isForced = forcedColors === "active";
        const unit = FocusRing.borderWidthOf(list.root);
        const color = FocusRing.colorOf(list.root, isForced ? "Highlight" : "var(--nol-accent)");
        const rings = await AccessibilityFixture.focusRingsAsync(list.root);
        const section = Waiting.present(list.section);
        const clip = Waiting.box(section);
        const state = Waiting.box(list.states[0]);

        expect(rings.filter(t => t.element.classList.contains("nol-teamrun-waiting-state")).map(t => [t.style, t.width, t.color, t.offset]))
          .toEqual([["solid", (isForced ? 2 : 1) * unit, color, -(isForced ? 2 : 1) * unit]]);
        const text = document.createRange();
        text.selectNodeContents(Waiting.present(list.states[0]));
        const glyphs = text.getBoundingClientRect();
        const reach = (isForced ? 2 : 1) * unit;

        expect([glyphs.left >= state.left + reach - 0.5, glyphs.right <= state.right - reach + 0.5]).toEqual([true, true]);
        expect([state.left >= clip.left + section.clientLeft - 0.5, state.right <= clip.left + section.clientLeft + section.clientWidth + 0.5,
          state.top >= clip.top - 0.5, state.bottom <= clip.bottom + 0.5]).toEqual([true, true, true, true]);
      });

    it("shows the menu of a message that couldn't be sent without the pointer or focus, and hides the menu of one that only waits", async () => {
      await list.renderAsync();
      await list.listAsync("c1", Waiting.waiting("w1", "look again", MessageDelivery.Queue, [], "Not sent."), Waiting.waiting("w2", "then the docs"),
        Waiting.waiting("w3", "and the map", MessageDelivery.Steer, [file], "Not sent."));

      expect(list.rows.map(t => getComputedStyle(Waiting.present(t.querySelector(".nol-teamrun-waiting-menu"))).opacity)).toEqual(["1", "0", "1"]);
    });

    it.each([26, 70])("ends a failed row at %s rem with its menu at the right on the reason's first line, the reason before it, and the files left",
      async width => {
        await list.renderAsync();
        list.root.style.width = `${AppearanceFixture.toPixels(width)}px`;
        const failure = "TeamRun couldn't tell whether the reply got this message. Check the reply, then send the message again or remove it. ".repeat(2);
        await list.listAsync("c1", Waiting.waiting("w1", "look again", MessageDelivery.Steer, [file], failure), Waiting.waiting("w2", "then the docs"),
          Waiting.waiting("w3", "and the map", MessageDelivery.Queue, [file], failure));
        const box = Waiting.contentOf(list.section);
        for (const index of [0, 2]) {
          const row = Waiting.present(list.rows[index]);
          const note = Waiting.present(list.states[index]);
          const files = Waiting.present(row.querySelector(".nol-teamrun-waiting-files"));
          const menu = Waiting.box(row.querySelector(".nol-teamrun-waiting-menu"));
          const words = document.createRange();
          words.selectNodeContents(note);
          const line = Waiting.present(words.getClientRects()[0]);

          expect([TextCover.lineCountOf(note) > 1, getComputedStyle(note).textAlign, TextCover.lineCountOf(files)]).toEqual([true, "end", 1]);
          AppearanceFixture.expectPixels(menu.right, box.right);
          AppearanceFixture.expectPixels(Waiting.box(note).right, menu.left - Waiting.space(1));
          expect(Math.abs(Waiting.middle(line) - Waiting.middle(menu))).toBeLessThan(1);
          AppearanceFixture.expectPixels(Waiting.box(files).left, box.left);
        }
        const isClear = Waiting.box(list.states[2]).left >= box.left + box.width / 2 + AppearanceFixture.measureLook("button-height") / 2;
        expect(isClear).toBe(width === 70);
      });

    it.each([26, Resources.columnWidth])("keeps a short failure of the last row on one line at %s rem", async width => {
      await list.renderAsync();
      list.root.style.width = `${AppearanceFixture.toPixels(width)}px`;
      await list.listAsync("c1", Waiting.waiting("w1", "look again", MessageDelivery.Queue, [], "The message was stopped before it was sent."));

      expect(TextCover.lineCountOf(Waiting.present(list.states[0]))).toBe(1);
    });
  });
});
