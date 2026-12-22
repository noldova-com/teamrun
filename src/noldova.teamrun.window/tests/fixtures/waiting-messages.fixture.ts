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
  AbilityCell,
  type AttachmentInput,
  EventName,
  MessageDelivery,
  MessageSendParams,
  type MethodName,
  ProviderAbility,
  ProviderKind,
  WaitingMessage,
  WaitingMessageIdParams,
  WaitingMessagesPayload,
  type WaitingNotice
} from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { WaitingMessagesComponent } from "../../src/app/components/waiting-messages/waiting-messages.component";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { SampleData } from "./sample-data.fixture";
import { Wait } from "./wait.fixture";

export class WaitingMessagesFixture {
  public static readonly steerless: ProviderKind = new ProviderKind("codex", "Codex", true, false, null, null, false, null, false, null, false, null,
    SampleData.abilities({ [ProviderAbility.SteerTurn]: AbilityCell.cannot("its agent reads a message only between replies") }));
  private readonly context: FakeWindowPartContext;
  private shown: ComponentFixture<WaitingMessagesComponent> | null = null;

  public constructor(context: FakeWindowPartContext) {
    this.context = context;
  }

  public get fixture(): ComponentFixture<WaitingMessagesComponent> {
    return WaitingMessagesFixture.present(this.shown);
  }

  public get root(): HTMLElement {
    return this.fixture.nativeElement as HTMLElement;
  }

  public get section(): HTMLElement | null {
    return this.root.querySelector<HTMLElement>(".nol-teamrun-waiting");
  }

  public get rows(): HTMLElement[] {
    return [...this.root.querySelectorAll<HTMLElement>(".nol-teamrun-waiting-row")];
  }

  public get states(): HTMLElement[] {
    return this.rows.map(t => WaitingMessagesFixture.present(t.querySelector<HTMLElement>(".nol-teamrun-waiting-state")));
  }

  public get bubbles(): HTMLElement[] {
    return this.rows.map(t => WaitingMessagesFixture.present(t.querySelector<HTMLElement>("nol-message.nol-teamrun-waiting-bubble")));
  }

  public static get tooltip(): string | null {
    return document.querySelector(".cdk-overlay-container nol-tooltip")?.textContent?.trim() ?? null;
  }

  public static waiting(id: string, text: string, delivery: MessageDelivery = MessageDelivery.Queue, attachments: readonly AttachmentInput[] = [],
    failure: string | null = null): WaitingMessage {
    return new WaitingMessage(id, delivery, new MessageSendParams("c1", text, SampleData.provenance.requested, "a1", attachments), SampleData.timestamp, failure);
  }

  public static present<T>(value: T | null | undefined): T {
    if (value === null || value === undefined)
      throw new Error("Not found.");
    return value;
  }

  public static describedBy(target: Element): string {
    return (target.getAttribute("aria-describedby") ?? "").split(" ").filter(t => t.length > 0).map(t => document.getElementById(t)?.textContent?.trim() ?? "")
      .join(" ");
  }

  public static action(name: string): HTMLButtonElement {
    return WaitingMessagesFixture.present(document.querySelector<HTMLButtonElement>(`button.nol-teamrun-waiting-${name}`));
  }

  public static box(target: Element | null | undefined): DOMRect {
    return WaitingMessagesFixture.present(target).getBoundingClientRect();
  }

  public static contentOf(target: HTMLElement | null): DOMRect {
    const area = WaitingMessagesFixture.present(target);
    const box = area.getBoundingClientRect();
    return new DOMRect(box.left + area.clientLeft, box.top + area.clientTop, area.clientWidth, area.clientHeight);
  }

  public static middle(rect: DOMRect): number {
    return rect.top + rect.height / 2;
  }

  public static space(step: number): number {
    return AppearanceFixture.measureLook(`space-${step}`);
  }

  public static gutterInsetOf(host: Element | null | undefined): number {
    const probe = WaitingMessagesFixture.present(host).appendChild(document.createElement("div"));
    probe.style.width = "var(--nol-teamrun-gutter-inset)";
    const width = probe.getBoundingClientRect().width;
    probe.remove();
    return width;
  }

  public async renderAsync(chatId: string | null = "c1"): Promise<void> {
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: this.context }, ChatStoreService.provider] });
    const store = ChatStoreService.of(this.context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    await store.selectConversation("c1");
    this.shown = TestBed.createComponent(WaitingMessagesComponent);
    this.shown.componentRef.setInput("chatId", chatId);
    await this.shown.whenStable();
  }

  public async listAsync(chatId: string, ...messages: readonly WaitingMessage[]): Promise<void> {
    this.context.emit(EventName.WaitingMessagesChanged, new WaitingMessagesPayload(chatId, messages).toJson());
    await this.fixture.whenStable();
  }

  public get notices(): (string | undefined)[] {
    return [...this.root.querySelectorAll(".nol-teamrun-waiting-notice .nol-teamrun-note-line-text")].map(t => t.textContent?.trim());
  }

  public async noticeAsync(chatId: string, ...notices: readonly WaitingNotice[]): Promise<void> {
    this.context.emit(EventName.WaitingMessagesChanged, new WaitingMessagesPayload(chatId, [], false, notices).toJson());
    await this.fixture.whenStable();
  }

  public partsOf(selector: string): (string | undefined)[] {
    return this.rows.map(t => t.querySelector(selector)?.textContent?.trim());
  }

  public async clickAsync(element: HTMLElement): Promise<void> {
    element.click();
    await this.fixture.whenStable();
  }

  public menuOfAsync(row: number): Promise<void> {
    return this.clickAsync(WaitingMessagesFixture.present(this.rows[row]?.querySelector<HTMLButtonElement>(".nol-teamrun-waiting-menu")));
  }

  public idOf(method: MethodName): string {
    return WaitingMessageIdParams.fromJson(this.context.parametersOf(method)).id;
  }
}
