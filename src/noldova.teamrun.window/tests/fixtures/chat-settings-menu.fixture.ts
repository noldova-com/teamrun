/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type ChatMemberSettings, ChatMemberSettingsParams, MethodName, ProviderModel, ProviderSpeed } from "@noldova/teamrun.protocol";

import type { ChatStoreService } from "../../src/app/services/chat-store.service";
import { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { MenuRow } from "./menu-row.fixture";
import { Required } from "./required.fixture";
import { SampleData } from "./sample-data.fixture";
import { Wait } from "./wait.fixture";

export class ChatSettingsMenu {
  private static readonly MENU: string = "nol-menu.nol-teamrun-chat-settings-menu";
  private static readonly BUTTON: string = "button.nol-teamrun-chat-settings";

  public static answerModelsOn(context: FakeWindowPartContext): void {
    context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([
      new ProviderModel("gpt-5", "GPT-5", "", ["low", "high"], true, null, true, "high", {},
        [new ProviderSpeed("standard"), new ProviderSpeed("fast", "Fast")], "standard", null, null, null, { high: "Runs long." }),
      new ProviderModel("gpt-5-mini", "GPT-5 mini", "", ["low", "medium"], false, null, true, "medium")]));
  }

  public static menu(): HTMLElement | null {
    return document.querySelector<HTMLElement>(ChatSettingsMenu.MENU);
  }

  public static rows(): HTMLButtonElement[] {
    return [...Required.of(ChatSettingsMenu.menu()).querySelectorAll<HTMLButtonElement>("button[nol-menu-item]")];
  }

  public static shownRowsOf(labelOf: (row: Element) => string | undefined): MenuRow[] {
    return ChatSettingsMenu.rows().map(t => new MenuRow(labelOf(t), t.getAttribute("aria-checked")));
  }

  public static groupLabels(): (string | undefined)[] {
    return [...Required.of(ChatSettingsMenu.menu()).querySelectorAll("nol-menu-group")]
      .map(t => t.querySelector(".nol-menu-label")?.textContent?.trim());
  }

  public static separator(): Element | null {
    return Required.of(ChatSettingsMenu.menu()).querySelector("nol-menu-separator");
  }

  public static useOwn(): HTMLButtonElement {
    return Required.of(Required.of(ChatSettingsMenu.menu()).querySelector<HTMLButtonElement>("button.nol-teamrun-use-own-settings"));
  }

  public static textOf(settings: ChatMemberSettings | null): string {
    if (Object.isNull(settings))
      return "own";
    const { model, effort, speed, usesDefaultEffort, usesDefaultSpeed } = settings;
    return [model ?? "-", effort ?? (usesDefaultEffort ? "default" : "-"), speed ?? (usesDefaultSpeed ? "default" : "-")].join(" ");
  }

  public static sentOf(context: FakeWindowPartContext): string[] {
    return context.requests
      .filter(t => t.method === FakeWindowPartContext.qualify(MethodName.ChatSetMemberSettings))
      .map(t => ChatMemberSettingsParams.fromJson(t.parameters))
      .map(t => `${t.chatId}/${t.teammateId} ${ChatSettingsMenu.textOf(t.settings)}`);
  }

  public static heldFor(store: ChatStoreService, teammateId: string): string {
    return ChatSettingsMenu.textOf(Required.of(store.membersOf(SampleData.conversation.id).find(t => t.teammateId === teammateId)).settings);
  }

  public static async openAsync(name: string, member: (name: string) => HTMLButtonElement, settle: () => Promise<void>): Promise<void> {
    await Wait.until(() => expect([ChatSettingsMenu.menu(), document.querySelector(ChatSettingsMenu.BUTTON)]).toEqual([null, null]));
    member(name).click();
    await settle();
    Required.of(document.querySelector<HTMLButtonElement>(ChatSettingsMenu.BUTTON)).click();
    await settle();
    await Wait.until(() => expect(ChatSettingsMenu.menu()).not.toBeNull());
  }
}
