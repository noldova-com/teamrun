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
  WaitingMessage
} from "@noldova/teamrun.protocol";
import { ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";
import { userEvent } from "vitest/browser";

import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { Resources } from "../../../../src/resources";
import { AccessibilityFixture } from "../../../fixtures/accessibility.fixture";
import { EmulatedMediaFixture } from "../../../fixtures/emulated-media.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { FocusRing } from "../../../fixtures/focus-ring.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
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
    ChatStoreService.release(context);
    document.documentElement.style.removeProperty(Resources.columnWidthProperty);
  });

  it("shows nothing until a message waits, then each one as your bubble with its whole text, its files and Waiting under it, for its own chat only", async () => {
    await list.renderAsync();
    expect(list.section).toBeNull();

    await list.listAsync("c1", Waiting.waiting("w1", "\n  look again  \nand the docs"), Waiting.waiting("w2", "", MessageDelivery.Steer, [file, file]));
    expect([list.section?.getAttribute("aria-label"), list.section?.querySelector("h2")]).toEqual([Resources.waitingMessagesLabel, null]);
    expect(list.bubbles.map(t => [t.querySelector(".nol-message-author"), t.querySelectorAll(".nol-message-avatar").length])).toEqual([[null, 0], [null, 0]]);
    await Wait.until(() => expect(list.bubbles.map(t => t.querySelector(".nol-message-content")?.textContent?.replace(/\s+/g, " ").trim() ?? ""))
      .toEqual(["look again and the docs", "No text"]), MarkdownWait.coldImport);
    expect(list.bubbles.map(t => [t.querySelector(".nol-message-footer"), t.querySelector(".nol-message-copy")])).toEqual([[null, null], [null, null]]);
    expect(list.partsOf(".nol-teamrun-waiting-files")).toEqual([undefined, "2 files"]);
    expect(list.states.map(t => [t.textContent?.trim(), t.getAttribute("tabindex"), t.getAttribute("role")]))
      .toEqual([[Resources.waitingTurnWord, "0", null], [Resources.waitingTurnWord, "0", null]]);
    expect(list.rows.map(t => t.querySelector(".nol-teamrun-waiting-menu")?.getAttribute("aria-label")))
      .toEqual([Resources.formatWaitingMenu("look again"), Resources.formatWaitingMenu("2 files")]);
    expect(list.root.querySelector("nol-chip")).toBeNull();

    await list.listAsync("c2", new WaitingMessage("w9", MessageDelivery.Queue, new MessageSendParams("c2", "elsewhere", SampleData.provenance.requested, "a1"),
      SampleData.timestamp));
    expect(list.rows).toHaveLength(2);
    list.fixture.componentRef.setInput("chatId", null);
    await list.fixture.whenStable();
    expect(list.section).toBeNull();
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

  it("offers Edit, Send now and then Remove past a divider, sends or removes the one asked, and offers Edit only while it may", async () => {
    context.answer(MethodName.WaitingMessageSendNow, () => null).answer(MethodName.WaitingMessageRemove, () => null);
    await list.renderAsync();
    await list.listAsync("c1", Waiting.waiting("w1", "look again"), Waiting.waiting("w2", "then the docs"));
    const edits: string[] = [];
    list.fixture.componentInstance.edit.subscribe(t => edits.push(t.id));

    await list.menuOfAsync(0);
    const menu = Waiting.present([...document.querySelectorAll("nol-menu")].at(-1));
    expect([...menu.querySelectorAll("button[nol-menu-item], nol-menu-separator")].map(t => t.querySelector(".nol-menu-item-label")?.textContent?.trim() ?? t.localName))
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

  it("offers no Edit for a message whose text the runtime clipped, since saving its preview would lose the rest, but still Send now and Remove", async () => {
    await list.renderAsync();
    const clipped = WaitingMessage.fromJson({ ...Waiting.waiting("w1", "x".repeat(4_096)).toJson(), clips: [{ path: "$.\"message\".\"text\"", length: 300_000 }] });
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
      const box = Waiting.box(list.section);

      AppearanceFixture.expectPixels(box.width, Math.min(AppearanceFixture.toPixels(width), AppearanceFixture.toPixels(Resources.columnWidth)));
      AppearanceFixture.expectPixels(box.left - Waiting.box(list.root).left, (Waiting.box(list.root).width - box.width) / 2);
      expect(Waiting.gutterInsetOf(list.section)).toBe(0);
      expect([Waiting.present(bubble).left >= box.left - 0.5, Waiting.present(bubble).right <= box.right + 0.5]).toEqual([true, true]);
      AppearanceFixture.expectPixels(Waiting.present(foot).top, Waiting.present(bubble).bottom);
      AppearanceFixture.expectPixels(Waiting.present(files).left, box.left);
      AppearanceFixture.expectPixels(Waiting.present(state).right, box.right);
      AppearanceFixture.expectPixels(Waiting.present(menu).right, Waiting.present(state).left - Waiting.space(1));
      for (const part of [files, menu, state])
        expect(Math.abs(Waiting.middle(Waiting.present(part)) - Waiting.middle(Waiting.present(foot)))).toBeLessThan(1);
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
      AppearanceFixture.expectPixels(section.getBoundingClientRect().height, window.innerHeight * 0.4);
      expect(section.scrollHeight).toBeGreaterThan(section.clientHeight);
    });

    it("rings Waiting with the kit's focus ring, the accent one border wide or Highlight two wide under forced colors", async () => {
      await list.renderAsync();
      await list.listAsync("c1", Waiting.waiting("w1", "wrong file"));
      const isForced = forcedColors === "active";
      const unit = FocusRing.borderWidthOf(list.root);
      const color = FocusRing.colorOf(list.root, isForced ? "Highlight" : "var(--nol-accent)");
      const rings = await AccessibilityFixture.focusRingsAsync(list.root);

      expect(rings.filter(t => t.element.classList.contains("nol-teamrun-waiting-state")).map(t => [t.style, t.width, t.color]))
        .toEqual([["solid", (isForced ? 2 : 1) * unit, color]]);
    });
  });
});
