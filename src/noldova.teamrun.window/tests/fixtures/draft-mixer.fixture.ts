/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { FailureCode } from "@noldova/desktop.protocol";
import { RuntimeRequestException } from "@noldova/desktop.window";
import { ChatIdParams, DraftDiscardParams, DraftReadParams, DraftSaveParams, ErrorCode, EventName, MessageDelivery, MessageSendParams, MessageSendResult, MethodName, ProviderKind, WaitingMessage,
  WaitingMessageEditParams, WaitingMessagesPayload } from "@noldova/teamrun.protocol";

import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ComposerDraftService } from "../../src/app/services/composer-draft.service";
import { ComposerComponent } from "../../src/app/components/composer/composer.component";
import { Resources } from "../../src/resources";
import { DeferredResponse } from "./deferred-response.fixture";
import { DraftBox } from "./draft-box.fixture";
import { DraftRows } from "./draft-rows.fixture";
import { FakeClock } from "./fake-clock.fixture";
import { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { PartReads } from "./part-reads.fixture";
import { RefusedError } from "./refused-error.fixture";
import { Required } from "./required.fixture";
import { SampleData } from "./sample-data.fixture";

export class DraftMixer {
  private static readonly chats: readonly string[] = ["c1", "c1", "c1", "c2"];

  private readonly context: FakeWindowPartContext;
  private readonly views: (ComponentFixture<ComposerComponent> | null)[] = [null, null];
  private readonly edited: string[][] = [[], []];
  private readonly rows: DraftRows = new DraftRows();
  private readonly other: FakeWindowPartContext = new FakeWindowPartContext();
  private readonly otherStore: ChatStoreService;
  private readonly boxes: Map<string, DraftBox> = new Map();
  private readonly late: (() => JsonValue)[] = [];
  private readonly waiting: Map<string, WaitingMessage> = new Map();
  private readonly held: DeferredResponse[] = [];
  private readonly sent: string[] = [];
  private readonly typed: Set<string> = new Set();
  private readonly elsewhere: Set<string> = new Set();
  private readonly told: Set<string> = new Set();
  private readonly lostAtClose: string[] = [];
  private state: number;
  private words: number = 0;
  private revision: number = 0;
  private isHealed: boolean = false;

  public readonly clock: FakeClock = new FakeClock(0);
  public readonly steps: string[] = [];

  public constructor(context: FakeWindowPartContext, seed: number) {
    this.context = context;
    this.state = seed;
    this.other.windowKey = "window-2";
    for (const window of [context, this.other])
      window.answer(MethodName.DraftRead, t => this.answerAsync(`${window.windowKey}'s read`, () => this.rows.read(DraftReadParams.fromJson(t)).toJson()))
        .answer(MethodName.DraftSave, t => this.answerAsync(`${window.windowKey}'s save`, () => this.save(DraftSaveParams.fromJson(t)), true))
        .answer(MethodName.DraftDiscard, t => this.answerAsync(`${window.windowKey}'s discard`, () => this.discard(DraftDiscardParams.fromJson(t)), true));
    this.otherStore = new ChatStoreService(this.other);
    context.answer(MethodName.MessageSend, t => this.answerAsync("send", () => this.send(MessageSendParams.fromJson(t))))
      .answer(MethodName.WaitingMessageEdit, t => this.answerAsync("edit", () => this.edit(WaitingMessageEditParams.fromJson(t))))
      .answer(MethodName.WaitingMessageList, t => this.waitingIn(ChatIdParams.fromJson(t).chatId).toJson())
      .answer(MethodName.ProviderKindList, () => [new ProviderKind("codex", "Codex", true, false, null, SampleData.codex.profile, true).toJson()])
      .answer(MethodName.ChatSessionReset, () => SampleData.userMessage.toJson())
      .fail(MethodName.ProviderSignOut, "still signed in");
  }

  public get lost(): readonly string[] {
    return [...this.lostAtClose, ...this.unkept];
  }

  private get unkept(): readonly string[] {
    const kept = [...this.sent, ...[...this.waiting.values()].map(t => t.message.text), ...this.rows.drafts.map(t => t.text)].join(" ");
    return [...this.typed].filter(t => !kept.includes(t));
  }

  public dispose(): void {
    this.otherStore.dispose();
  }

  public async runAsync(steps: number): Promise<void> {
    for (let step = 0; step < steps; step++) {
      this.act(this.below(this.views.length));
      await this.drainAsync();
    }
    await this.endAsync();
  }

  private act(index: number): void {
    const view = this.views[index];
    const label = document.querySelector("nol-teamrun-confirm-dialog .nol-teamrun-confirm")?.textContent?.trim() ?? String.empty;
    const answer = document.querySelector<HTMLButtonElement>(`nol-teamrun-confirm-dialog ${this.chance(2) && label !== String.empty ? ".nol-teamrun-confirm" : ".nol-teamrun-cancel"}`);
    const choice = this.below(21);
    if (choice < 3)
      this.answerHeld();
    else if (choice === 3)
      this.arriveLate();
    else if (choice === 4)
      this.wait();
    else if (choice === 5)
      this.typeElsewhere();
    else if (choice === 6)
      this.queue();
    else if (choice === 7)
      this.deliver();
    else if (choice === 20)
      this.closeWindow();
    else if (!Object.isNull(answer))
      this.press(answer);
    else if (Object.isNullOrUndefined(view))
      this.open(index);
    else if (choice === 8)
      this.close(index, view);
    else if (choice === 9)
      this.show(index, view, this.chat());
    else if (choice < 12)
      this.enter(index, view);
    else if (choice === 12)
      this.command(index, view);
    else if (choice === 13)
      this.editLast(index, view);
    else if (choice === 14)
      this.escape(index, view);
    else if (choice === 15)
      this.compose(index, view);
    else
      this.type(index, view);
  }

  private open(index: number): void {
    const view = TestBed.createComponent(ComposerComponent);
    this.views[index] = view;
    this.show(index, view, this.chat());
  }

  private show(index: number, view: ComponentFixture<ComposerComponent>, chatId: string): void {
    this.steps.push(`tab ${index} shows ${chatId}`);
    view.componentRef.setInput("conversationId", chatId);
    view.detectChanges();
  }

  private close(index: number, view: ComponentFixture<ComposerComponent>): void {
    this.steps.push(`tab ${index} closes`);
    view.destroy();
    this.views[index] = null;
  }

  private closeWindow(): void {
    this.steps.push("the window is asked to close");
    void Promise.all([...this.context.saves].map(t => t())).then(() => {
      this.steps.push("the window may close");
      this.lostAtClose.push(...this.unkept.filter(t => !this.told.has(t) && !this.elsewhere.has(t)));
    }, () => {
      this.steps.push("the window stays open");
      for (const word of this.unkept)
        this.told.add(word);
    });
    if (this.chance(2))
      this.clock.advance(Resources.draftCloseTimeout);
  }

  private type(index: number, view: ComponentFixture<ComposerComponent>): void {
    const box = DraftMixer.boxOf(view);
    if (box.readOnly)
      return;
    const word = this.word();
    if (DraftMixer.isEditing(view))
      this.edited[index]?.push(word);
    this.write(index, view, `${box.value}${this.chance(3) ? Resources.paragraphSeparator : " "}${word}`);
  }

  private compose(index: number, view: ComponentFixture<ComposerComponent>): void {
    const box = DraftMixer.boxOf(view);
    if (box.readOnly)
      return;
    const isStarting = this.chance(2);
    this.steps.push(`tab ${index} ${isStarting ? "starts" : "ends"} a composition`);
    box.dispatchEvent(new CompositionEvent(isStarting ? "compositionstart" : "compositionend", { bubbles: true }));
    if (isStarting)
      this.type(index, view);
    view.detectChanges();
  }

  private write(index: number, view: ComponentFixture<ComposerComponent>, text: string): void {
    const box = DraftMixer.boxOf(view);
    this.steps.push(`tab ${index} types ${JSON.stringify(text)} over ${JSON.stringify(box.value)}`);
    box.value = text;
    box.setSelectionRange(text.length, text.length);
    box.dispatchEvent(new Event("input", { bubbles: true }));
    view.detectChanges();
  }

  private enter(index: number, view: ComponentFixture<ComposerComponent>): void {
    this.steps.push(`tab ${index} presses Enter on ${JSON.stringify(DraftMixer.boxOf(view).value)}`);
    this.key(view, Resources.enterKey);
  }

  private command(index: number, view: ComponentFixture<ComposerComponent>): void {
    const box = DraftMixer.boxOf(view);
    if (box.readOnly || !String.isNullOrWhitespace(box.value) || DraftMixer.isEditing(view))
      return;
    this.write(index, view, this.chance(3) ? Resources.resetCommand : Resources.logoutCommand);
    this.enter(index, view);
  }

  private editLast(index: number, view: ComponentFixture<ComposerComponent>): void {
    this.steps.push(`tab ${index} presses Up on ${JSON.stringify(DraftMixer.boxOf(view).value)}`);
    const wasEditing = DraftMixer.isEditing(view);
    this.key(view, Resources.arrowUpKey);
    if (!wasEditing)
      this.edited[index] = [];
  }

  private escape(index: number, view: ComponentFixture<ComposerComponent>): void {
    if (!DraftMixer.isEditing(view) || DraftMixer.boxOf(view).readOnly)
      return;
    this.steps.push(`tab ${index} cancels its edit`);
    for (const word of this.edited[index] ?? [])
      this.typed.delete(word);
    this.press(Required.of(PartReads.elementOf(view.nativeElement).querySelector<HTMLButtonElement>(".nol-teamrun-composer-cancel-edit")));
    view.detectChanges();
  }

  private key(view: ComponentFixture<ComposerComponent>, key: string): void {
    DraftMixer.boxOf(view).dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    view.detectChanges();
  }

  private press(button: HTMLButtonElement): void {
    this.steps.push(`presses ${button.className}`);
    button.click();
  }

  private wait(): void {
    this.steps.push("the save interval passes");
    this.clock.advance(Resources.draftSaveInterval);
  }

  private typeElsewhere(): void {
    const chatId = this.chat();
    const found = this.boxes.get(chatId);
    if (Object.isUndefined(found)) {
      this.steps.push(`another window opens ${chatId}`);
      const box = new DraftBox(ComposerDraftService.of(this.other, this.otherStore, this.clock, Resources.draftSaveInterval), chatId);
      box.opened.catch(() => undefined);
      this.boxes.set(chatId, box);
      return;
    }
    const word = this.word();
    this.elsewhere.add(word);
    const text = `${found.text}${this.chance(3) ? Resources.paragraphSeparator : " "}${word}`;
    this.steps.push(`another window types ${JSON.stringify(text)} over ${JSON.stringify(found.text)} in ${chatId}`);
    found.type(text);
  }

  private queue(): void {
    const chatId = this.chat();
    const id = `w${++this.revision}`;
    this.steps.push(`${id} waits in ${chatId}`);
    this.waiting.set(id, new WaitingMessage(id, MessageDelivery.Queue, new MessageSendParams(chatId, this.word(), SampleData.provenance.requested, "a1"), SampleData.timestamp));
    this.context.emit(EventName.WaitingMessagesChanged, this.waitingIn(chatId).toJson());
  }

  private deliver(): void {
    const message = [...this.waiting.values()].at(-1);
    if (Object.isUndefined(message))
      return;
    this.steps.push(`${message.id} is sent from the queue as ${JSON.stringify(message.message.text)}`);
    this.waiting.delete(message.id);
    this.sent.push(message.message.text);
    this.context.emit(EventName.WaitingMessagesChanged, this.waitingIn(message.chatId).toJson());
  }

  private waitingIn(chatId: string): WaitingMessagesPayload {
    return new WaitingMessagesPayload(chatId, [...this.waiting.values()].filter(t => t.chatId === chatId));
  }

  private async answerAsync(name: string, act: () => JsonValue, isDelayed: boolean = false): Promise<JsonValue> {
    const fate = this.isHealed ? 9 : this.below(10);
    if (!this.isHealed && this.chance(2)) {
      const held = new DeferredResponse();
      this.held.push(held);
      await held.promise;
    }
    if (fate === 0) {
      this.steps.push(`${name} fails`);
      throw new RuntimeRequestException(FailureCode.Disconnected, "offline");
    }
    if (fate === 2 && isDelayed) {
      this.steps.push(`${name} fails but is still under way`);
      this.late.push(act);
      throw new RuntimeRequestException(FailureCode.Disconnected, "offline");
    }
    const answer = act();
    this.steps.push(`${name} ${fate === 1 ? "arrives, but its answer is lost" : "is answered"}`);
    if (fate === 1)
      throw new RuntimeRequestException(FailureCode.Disconnected, "offline");
    return answer;
  }

  private answerHeld(): void {
    this.held.splice(this.below(Math.max(1, this.held.length)), 1)[0]?.resolve(null);
  }

  private arriveLate(): void {
    const write = this.late.shift();
    if (Object.isUndefined(write))
      return;
    this.steps.push("a write that failed before arrives late");
    try {
      write();
    }
    catch (error) {
      this.steps.push(`it is refused: ${String(error)}`);
    }
  }

  private save(params: DraftSaveParams): JsonValue {
    const draft = this.rows.save(params, () => SampleData.savedDraft(params, 1).attachments);
    this.steps.push(`${params.chatId} stores ${JSON.stringify(params.text)}`);
    return draft.toJson();
  }

  private discard(params: DraftDiscardParams): JsonValue {
    const state = this.rows.discard(params);
    this.steps.push(`${params.chatId} stores nothing`);
    return state.toJson();
  }

  private send(params: MessageSendParams): JsonValue {
    this.steps.push(`sent ${JSON.stringify(params.text)}`);
    this.sent.push(params.text);
    return new MessageSendResult(SampleData.userMessage, []).toJson();
  }

  private edit(params: WaitingMessageEditParams): JsonValue {
    const found = this.waiting.get(params.id);
    if (Object.isUndefined(found))
      throw new RefusedError("The message no longer waits.", ErrorCode.NotFound, params.id);
    this.waiting.set(found.id, new WaitingMessage(found.id, found.delivery, params.message, found.createdAt));
    this.context.emit(EventName.WaitingMessagesChanged, this.waitingIn(found.chatId).toJson());
    return null;
  }

  private async endAsync(): Promise<void> {
    this.steps.push("everything answers again, and both tabs and the window close");
    this.isHealed = true;
    for (let round = 0; round < 20; round++) {
      document.querySelector<HTMLButtonElement>("nol-teamrun-confirm-dialog .nol-teamrun-cancel")?.click();
      while (this.held.length > 0)
        this.answerHeld();
      this.arriveLate();
      await this.drainAsync();
    }
    for (const [index, view] of this.views.entries())
      if (!Object.isNull(view))
        this.close(index, view);
    await this.drainAsync();
    for (let round = 0; round < 3; round++)
      for (const window of [this.context, this.other])
        await Promise.allSettled([...window.saves].map(t => t()));
  }

  private async drainAsync(): Promise<void> {
    for (let turn = 0; turn < 60; turn++)
      await Promise.resolve();
    for (const view of this.views)
      view?.detectChanges();
  }

  private word(): string {
    const word = `<${++this.words}>`;
    this.typed.add(word);
    return word;
  }

  private chat(): string {
    return Required.of(DraftMixer.chats[this.below(DraftMixer.chats.length)]);
  }

  private chance(of: number): boolean {
    return this.below(of) === 0;
  }

  private below(limit: number): number {
    this.state = (this.state + 0x6D2B79F5) | 0;
    let mixed = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) % limit;
  }

  private static boxOf(view: ComponentFixture<ComposerComponent>): HTMLTextAreaElement {
    return Required.of(PartReads.elementOf(view.nativeElement).querySelector("textarea"));
  }

  private static isEditing(view: ComponentFixture<ComposerComponent>): boolean {
    return !Object.isNull(PartReads.elementOf(view.nativeElement).querySelector(".nol-teamrun-composer-editing"));
  }
}
