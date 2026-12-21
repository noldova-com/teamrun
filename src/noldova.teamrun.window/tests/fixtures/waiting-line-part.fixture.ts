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
import { Approval, ApprovalDecideParams, ApprovalListParams, ApprovalStatus, type Chat, EventName, MethodName } from "@noldova/teamrun.protocol";
import { provideMarkdown } from "@noldova/ui.components.angular/markdown";

import { WaitingLineComponent } from "../../src/app/components/waiting-line/waiting-line.component";
import type { WaitingNote } from "../../src/app/models/waiting-note";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ClockService } from "../../src/app/services/clock.service";
import { TimeFormatService } from "../../src/app/services/time-format.service";
import { Resources } from "../../src/resources";
import { FakeClock } from "./fake-clock.fixture";
import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { OrganizationChats } from "./organization-chats.fixture";
import { PartReads } from "./part-reads.fixture";
import { SampleData } from "./sample-data.fixture";
import { TeammateFixture } from "./teammate.fixture";
import { Wait } from "./wait.fixture";

export class WaitingLinePart {
  public static readonly historyChatId: string = "c2";

  public readonly context: FakeWindowPartContext;
  public readonly clock: FakeClock;
  public readonly fixture: ComponentFixture<WaitingLineComponent>;

  private constructor(context: FakeWindowPartContext, note: WaitingNote, clock: FakeClock) {
    this.context = context;
    this.clock = clock;
    this.fixture = TestBed.createComponent(WaitingLineComponent);
    this.fixture.componentRef.setInput("note", note);
    this.fixture.componentRef.setInput("noteId", "m9");
    this.fixture.componentRef.setInput("historyChatId", WaitingLinePart.historyChatId);
    this.fixture.componentRef.setInput("labelId", "line-1");
    this.fixture.autoDetectChanges();
  }

  public get root(): HTMLElement {
    return PartReads.elementOf(this.fixture.nativeElement);
  }

  public static async createAsync(note: WaitingNote, approvals: readonly Approval[] = [SampleData.approval],
    chats: readonly Chat[] = [], clock: FakeClock = new FakeClock(Date.now())): Promise<WaitingLinePart> {
    const context = SampleData.createContext();
    new TeammateFixture(context);
    OrganizationChats.answer(context, chats);
    context.answer(MethodName.ApprovalListPending, () => approvals.filter(t => t.status === ApprovalStatus.Pending).map(t => t.toJson()));
    context.answer(MethodName.ApprovalList, t => {
      const params = ApprovalListParams.fromJson(t);
      return Object.isNull(params.afterId) && params.messageId === note.messageId && params.chatId === note.chatId ? approvals.map(u => u.toJson()) : [];
    });
    context.answer(MethodName.ApprovalDecide, t => {
      const { approvalId, optionId } = ApprovalDecideParams.fromJson(t);
      const asked = approvals.find(u => u.id === approvalId) ?? SampleData.approval;
      return asked.withDecision(optionId, SampleData.timestamp).toJson();
    });
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: ClockService, useValue: clock },
      ChatStoreService.provider, provideMarkdown()] });
    const part = new WaitingLinePart(context, note, clock);
    await Wait.until(() => expect(ChatStoreService.of(context).loaded()).toBe(true));
    await part.fixture.whenStable();
    return part;
  }

  public static decided(): string {
    return TestBed.inject(TimeFormatService).dateTime(SampleData.timestamp);
  }

  public rows(): HTMLElement[] {
    return [...this.root.querySelectorAll<HTMLElement>(".nol-teamrun-answer-row")];
  }

  public rowTexts(): string[] {
    return this.rows().map(t => t.textContent.replaceAll(/\s+/gu, " ").trim());
  }

  public buttonsOf(index: number): string[] {
    return [...this.rows()[index]?.querySelectorAll<HTMLElement>(".nol-teamrun-answer-buttons button") ?? []].map(t => t.textContent.trim());
  }

  public button(index: number, label: string): HTMLButtonElement {
    const found = [...this.rows()[index]?.querySelectorAll<HTMLButtonElement>("button") ?? []].find(t => t.textContent.trim() === label);
    return PartReads.buttonOf(found);
  }

  public async showAsync(count: number): Promise<void> {
    await Wait.until(() => expect(this.rows()).toHaveLength(count));
    await this.passGuardAsync();
  }

  public async passGuardAsync(): Promise<void> {
    await this.fixture.whenStable();
    this.clock.advance(Resources.answerLineGuardMilliseconds);
  }

  public emitApproval(approval: Approval): void {
    this.context.emit(EventName.ApprovalUpdated, approval.toJson());
  }

  public glyph(): string | undefined {
    return PartReads.text(this.root, ".nol-teamrun-waiting-glyph");
  }

  public text(): string | undefined {
    return PartReads.text(this.root, ".nol-teamrun-waiting-text")?.replaceAll(/[ \n]+/gu, " ");
  }

  public async settleAsync(status: ApprovalStatus): Promise<void> {
    const ask = SampleData.approval;
    this.context.emit(EventName.ApprovalUpdated, new Approval(ask.id, ask.messageId, ask.kind, ask.nativeKind, ask.summary, null, ask.options, status,
      status === ApprovalStatus.Approved ? "yes" : null, ask.createdAt, SampleData.timestamp).toJson());
    await Wait.until(() => expect(ChatStoreService.of(this.context).pendingApprovals()).toEqual([]));
    await this.fixture.whenStable();
  }

  public release(): void {
    ChatStoreService.release(this.context);
  }
}
