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

  it("shows nothing until a message waits, then a titled list of each one's way, first line and files, for its own chat only", async () => {
    await list.renderAsync();
    expect(list.section).toBeNull();

    await list.listAsync("c1", Waiting.waiting("w1", "\n  look again  \nand the docs"), Waiting.waiting("w2", "", MessageDelivery.Steer, [file, file]));
    expect([list.section?.getAttribute("aria-label"), list.section?.querySelector("h2")?.textContent?.trim()])
      .toEqual([Resources.waitingMessagesLabel, "Waiting (2)"]);
    expect(list.partsOf("nol-chip")).toEqual(["Queue", "Steer"]);
    expect(list.partsOf(".nol-teamrun-waiting-text")).toEqual(["look again", "2 files"]);
    expect(list.partsOf(".nol-teamrun-waiting-files")).toEqual([undefined, "2 files"]);
    expect(list.rows.map(t => t.querySelector(".nol-teamrun-waiting-menu")?.getAttribute("aria-label")))
      .toEqual([Resources.formatWaitingMenu("look again"), Resources.formatWaitingMenu("2 files")]);
    expect(list.noteButtons).toEqual([null, null]);
    expect(list.chips.map(t => [t.getAttribute("tabindex"), Waiting.describedBy(t)])).toEqual([[null, ""], [null, ""]]);

    await list.listAsync("c2", new WaitingMessage("w9", MessageDelivery.Queue, new MessageSendParams("c2", "elsewhere", SampleData.provenance.requested, "a1"),
      SampleData.timestamp));
    expect(list.rows).toHaveLength(2);
    list.fixture.componentRef.setInput("chatId", null);
    await list.fixture.whenStable();
    expect(list.section).toBeNull();
  });

  it("puts why a Steer message waits while the reply's provider can't steer, until the reply ends, and a failed message's failure in a button around its chip, named by the chip and described by the note", async () => {
    context.answer(MethodName.ProviderKindList, () => [Waiting.steerless.toJson(), SampleData.claude.toJson()]);
    await list.renderAsync();
    await list.listAsync("c1", Waiting.waiting("w1", "look again", MessageDelivery.Steer), Waiting.waiting("w2", "then the docs"),
      Waiting.waiting("w3", "wrong file", MessageDelivery.StopAndSend, [], "The provider is gone."));
    const steer = "Waits for the reply to end. Codex can't read a message during its reply: its agent reads a message only between replies.";

    await Wait.until(() => expect(list.noteButtons.map(t => Object.isNull(t) ? null : Waiting.describedBy(t))).toEqual([steer, null, "The provider is gone."]));
    const first = Waiting.present(list.noteButtons[0]);
    const failed = Waiting.present(list.noteButtons[2]);
    expect(list.noteButtons.map(t => Object.isNull(t) ? null : [t.type, t.textContent?.trim(), t.hasAttribute("aria-label"), t.hasAttribute("aria-labelledby"),
      Object.isNull(t.querySelector("nol-chip"))])).toEqual([["button", "Steer", false, false, false], null, ["button", "Stop and send", false, false, false]]);
    expect(list.chips.map(t => [t.hasAttribute("tabindex"), t.hasAttribute("aria-describedby")])).toEqual([[false, false], [false, false], [false, false]]);
    expect(list.rows.map(t => t.querySelector("p"))).toEqual([null, null, null]);
    expect(list.chips.map(t => t.classList.contains("nol-chip-failed"))).toEqual([false, false, true]);
    expect(list.chips.map(t => t.classList.contains("nol-chip-status"))).toEqual([true, true, true]);
    try {
      Waiting.present(list.rows[0]?.querySelector<HTMLElement>(".nol-teamrun-waiting-menu")).focus();
      await userEvent.tab({ shift: true });
      expect(document.activeElement).toBe(first);
      await Wait.until(() => expect(Waiting.tooltip).toBe(steer));
      await userEvent.hover(failed);
      await Wait.until(() => expect(Waiting.tooltip).toBe("The provider is gone."));
    } finally {
      await userEvent.unhover(failed);
    }

    context.emit(EventName.MessageUpdated, SampleData.withStatus(SampleData.reply, MessageStatus.Completed).toJson());
    await Wait.until(() => expect(list.noteButtons.map(t => Object.isNull(t) ? null : Waiting.describedBy(t))).toEqual([null, null, "The provider is gone."]));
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

    it.each([20, 70])("keeps each row on one line, with no note line under it, within the composer's width at %srem, from its chip at the start to its menu at the end, its text cut off", async width => {
      await list.renderAsync();
      list.root.style.width = `${AppearanceFixture.toPixels(width)}px`;
      await list.listAsync("c1", Waiting.waiting("w1", "look again ".repeat(40), MessageDelivery.Steer, [file], "The provider is gone."));
      const row = Waiting.present(list.rows[0]);
      const [note, chip, text, files, menu] = [".nol-teamrun-waiting-note", "nol-chip", ".nol-teamrun-waiting-text", ".nol-teamrun-waiting-files", ".nol-teamrun-waiting-menu"]
        .map(t => Waiting.box(row.querySelector(t)));
      const box = Waiting.box(list.section);

      AppearanceFixture.expectPixels(box.width, Math.min(AppearanceFixture.toPixels(width), AppearanceFixture.toPixels(Resources.columnWidth)));
      AppearanceFixture.expectPixels(box.left - Waiting.box(list.root).left, (Waiting.box(list.root).width - box.width) / 2);
      expect(Waiting.gutterInsetOf(list.section)).toBe(0);
      AppearanceFixture.expectPixels(Waiting.box(list.section?.querySelector("h2")).left, box.left + Waiting.gutterInsetOf(list.section));
      for (const edge of ["left", "top", "right", "bottom"] as const)
        AppearanceFixture.expectPixels(Waiting.present(note)[edge], Waiting.present(chip)[edge]);
      AppearanceFixture.expectPixels(Waiting.present(chip).left, box.left + Waiting.gutterInsetOf(list.section));
      AppearanceFixture.expectPixels(Waiting.present(menu).right, box.right);
      AppearanceFixture.expectPixels(Waiting.present(text).left, Waiting.present(chip).right + Waiting.space(2));
      AppearanceFixture.expectPixels(Waiting.present(files).left, Waiting.present(text).right + Waiting.space(2));
      AppearanceFixture.expectPixels(Waiting.present(menu).left, Waiting.present(files).right + Waiting.space(2));
      for (const part of [chip, text, files])
        expect(Math.abs(Waiting.middle(Waiting.present(part)) - Waiting.middle(Waiting.present(menu)))).toBeLessThan(1);
      AppearanceFixture.expectTruncates(Waiting.present(row.querySelector<HTMLElement>(".nol-teamrun-waiting-text")));
      AppearanceFixture.expectPixels(Waiting.box(row).height, Math.max(...[chip, text, files, menu].map(t => Waiting.present(t).height)));
    });

    it("rings a chip's note button with the kit's focus ring, the accent one border wide or Highlight two wide under forced colors", async () => {
      await list.renderAsync();
      await list.listAsync("c1", Waiting.waiting("w1", "wrong file", MessageDelivery.Queue, [], "The provider is gone."));
      const isForced = forcedColors === "active";
      const unit = FocusRing.borderWidthOf(list.root);
      const color = FocusRing.colorOf(list.root, isForced ? "Highlight" : "var(--nol-accent)");
      const rings = await AccessibilityFixture.focusRingsAsync(list.root);

      expect(rings.filter(t => t.element.classList.contains("nol-teamrun-waiting-note")).map(t => [t.style, t.width, t.color]))
        .toEqual([["solid", (isForced ? 2 : 1) * unit, color]]);
    });
  });
});
