/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import {
  AuthStatus, ChatMember, Harness, MethodName, PlanUsage, PlanWindow, PlanWindowName, Provider, ProviderListModelsParams, ProviderModel,
  Teammate, TeammateFallback
} from "@noldova/teamrun.protocol";
import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { page } from "vitest/browser";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import type { FakeWindowPartContext } from "../fixtures/fake-window-part-context.fixture";
import { PartReads } from "../fixtures/part-reads.fixture";
import { Required } from "../fixtures/required.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { TeammateFixture } from "../fixtures/teammate.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { ComposerComponent } from "../../src/app/components/composer/composer.component";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { Resources } from "../../src/resources";

describe("the sustain page's docs shot of the message box's menu while a teammate works on another provider", () => {
  const width = window.innerWidth;
  const height = window.innerHeight;
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ComposerComponent>;

  const element = (): HTMLElement => PartReads.elementOf(fixture.nativeElement);
  const menu = (): HTMLElement => Required.of(document.querySelector<HTMLElement>("nol-menu.nol-teamrun-composer-picker-menu"));

  beforeEach(async () => {
    await page.viewport(1200, 940);
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    context = SampleData.createContext();
    const people = new TeammateFixture(context);
    people.teammates = [new Teammate("alice", "Builder", null, "a1", Harness.Provider, "gpt-5", "high", "t", "t", null, null, null, [], true,
      [new TeammateFallback("a4", "opus", "high")])];
    people.members = [new ChatMember("c1", "alice", "t", null, false)];
    context.answer(MethodName.ProviderKindList, () => [SampleData.codex, SampleData.claude].map(t => ({ ...t.toJson(), reportsLimits: true })))
      .answer(MethodName.ProviderList, () => [
        new Provider("a1", "codex", "Monday", "/profiles/monday", AuthStatus.LoggedIn, null, null, null, null, SampleData.timestamp),
        new Provider("a4", "claude", "Tuesday", "/profiles/tuesday", AuthStatus.LoggedIn, null, null, null, null, SampleData.timestamp)].map(t => t.toJson()))
      .answer(MethodName.PlanUsageList, () => [
        new PlanUsage("codex", "a1", [new PlanWindow(PlanWindowName.Weekly, 100, null)], SampleData.timestamp, null, true).toJson()])
      .answer(MethodName.ProviderModelCatalog, t => SampleData.catalog([ProviderListModelsParams.fromJson(t).kind === "claude"
        ? new ProviderModel("opus", "Opus 5.6", "", ["high", "max"], true, null, true, "high")
        : new ProviderModel("gpt-5", "GPT-5", "", ["low", "high"], true, null, true)]));
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }] });
  });

  afterEach(async () => {
    ChatStoreService.release(context);
    AppearanceFixture.reset();
    await page.viewport(width, height);
  });

  it("shows whose settings the next reply uses and the way to change them, in light and dark", async () => {
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    await store.selectConversation("c1");
    fixture = TestBed.createComponent(ComposerComponent);
    fixture.componentRef.setInput("conversationId", "c1");
    element().style.display = "block";
    element().style.width = "600px";
    fixture.autoDetectChanges();
    const picker = Required.of(element().querySelector<HTMLButtonElement>(".nol-teamrun-composer-picker"));
    await Wait.until(() => expect(PartReads.text(picker, ".nol-teamrun-composer-label")).toBe("@Builder · Opus 5.6 · High"));

    picker.click();
    await Wait.until(() => expect(PartReads.text(menu(), ".nol-teamrun-composer-away")).toBe(Resources.formatSettingsFromSustain("Claude Code")));
    expect(PartReads.text(menu(), ".nol-teamrun-change-in-teammate .nol-menu-item-label")).toBe(Resources.changeInTeammateLabel);

    const cut = (): readonly string[] => [...menu().querySelectorAll<HTMLElement>(".nol-menu-item-label")].filter(t => t.scrollWidth > t.clientWidth)
      .map(t => t.textContent.trim());
    expect(cut()).toEqual([]);
    menu().style.width = `${Math.ceil(menu().getBoundingClientRect().width)}px`;
    menu().style.maxWidth = "none";
    await DocsShot.takeAsync("sustain-change-in-teammate", menu(), false, async () => {
      await expect.poll(cut, { message: "the menu's rows that are cut in the picture" }).toEqual([]);
      expect(menu().getBoundingClientRect().right, "the menu's end, within the window").toBeLessThanOrEqual(window.innerWidth);
    });
  });
});
