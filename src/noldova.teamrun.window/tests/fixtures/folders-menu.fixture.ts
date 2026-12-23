/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ComponentFixture } from "@angular/core/testing";

import "@noldova/context.core";
import { ChatFolderAttachParams, type MethodName } from "@noldova/teamrun.protocol";
import { userEvent } from "vitest/browser";

import type { ConversationMembersComponent } from "../../src/app/components/conversation-members/conversation-members.component";
import { Resources } from "../../src/resources";
import { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { PartReads } from "./part-reads.fixture";
import { Required } from "./required.fixture";
import { Wait } from "./wait.fixture";

export class FoldersMenu {
  private static readonly BUTTON: string = ".nol-teamrun-folders";
  private static readonly ROW: string = ".nol-teamrun-folder";
  private static readonly NAME: string = ".nol-menu-item-label";
  private static readonly SCRATCH: string = ".nol-teamrun-scratch-folder .nol-menu-item-description";

  private readonly host: () => ComponentFixture<ConversationMembersComponent>;
  private readonly context: () => FakeWindowPartContext;

  public constructor(host: () => ComponentFixture<ConversationMembersComponent>, context: () => FakeWindowPartContext) {
    this.host = host;
    this.context = context;
  }

  public static row(name: string): HTMLElement {
    const found = [...document.querySelectorAll<HTMLElement>(FoldersMenu.ROW)].find(t => t.querySelector(FoldersMenu.NAME)?.textContent?.trim() === name);
    if (Object.isUndefined(found))
      throw new Error(`No folder row reads ${name}.`);

    return found;
  }

  public static item(name: string): HTMLButtonElement {
    return PartReads.buttonOf(FoldersMenu.row(name).querySelector("button[nol-menu-item]"));
  }

  public static action(name: string, label: string): HTMLButtonElement {
    return PartReads.buttonOf([...FoldersMenu.row(name).querySelectorAll(".nol-menu-item-action")].find(t => t.getAttribute("aria-label") === label));
  }

  public static removeOf(name: string): HTMLButtonElement {
    return FoldersMenu.action(name, Resources.formatRemoveFolderLabel(name));
  }

  public static isDisabled(item: Element): boolean {
    return item.getAttribute("aria-disabled") === "true";
  }

  public static focusedLabel(): string | undefined {
    const focused = document.activeElement;
    if (Object.isNull(focused))
      return undefined;

    return focused.getAttribute("aria-label") ?? PartReads.text(focused, FoldersMenu.NAME);
  }

  public static centreOf(box: DOMRect): number {
    return box.top + box.height / 2;
  }

  public static describedNames(action: Element): (string | undefined)[] {
    return Required.of(action.getAttribute("aria-describedby")).split(" ").map(t => PartReads.text(Required.of(document.getElementById(t)), FoldersMenu.NAME));
  }

  public button(): HTMLButtonElement {
    return PartReads.buttonOf(this.element().querySelector(FoldersMenu.BUTTON));
  }

  public buttonPart(selector: string): HTMLElement {
    return PartReads.one(this.button(), selector);
  }

  public buttonName(): HTMLElement | null {
    return this.button().querySelector<HTMLElement>(".nol-teamrun-folders-name");
  }

  public count(): string | null {
    return this.button().querySelector(".nol-teamrun-folders-count")?.textContent?.trim() ?? null;
  }

  public requested(method: MethodName): string[] {
    return this.context().requests.filter(t => t.method === FakeWindowPartContext.qualify(method)).map(t => ChatFolderAttachParams.fromJson(t.parameters).folder);
  }

  public async openAsync(): Promise<HTMLElement> {
    this.button().click();
    await this.settleAsync();

    const menu = await Wait.until(() => {
      const found = document.querySelector<HTMLElement>("nol-menu");
      if (Object.isNull(found))
        throw new Error("The folder menu isn't open.");

      return found;
    });
    await Wait.until(() => expect(PartReads.text(menu, FoldersMenu.SCRATCH)).not.toMatch(/^Counting/u));
    return menu;
  }

  public async openByKeysAsync(): Promise<void> {
    this.button().focus();
    await userEvent.keyboard("{Enter}");
    await Wait.until(() => expect(document.activeElement?.matches("button[nol-menu-item]")).toBe(true));
  }

  public async closeAsync(): Promise<void> {
    this.button().click();
    await Wait.until(() => expect(document.querySelector("nol-menu")).toBeNull());
    await this.settleAsync();
  }

  public async settleAsync(): Promise<void> {
    await this.host().whenStable();
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    await this.host().whenStable();
  }

  private element(): HTMLElement {
    return PartReads.elementOf(this.host().nativeElement);
  }
}
