/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal, type WritableSignal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { provideMarkdown } from "@noldova/ui.components.angular/markdown";

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { WindowPartTokens } from "@noldova/desktop.window";
import {
  Approval, ApprovalDecideParams, ApprovalKind, ApprovalOption, ApprovalOutcome, type ApprovalQuestion, ApprovalScope, ApprovalStatus, AuthStatus,
  Chat, ChatListParams, EventName,
  Harness, Message, MessageAuthor, type MessageDetail, MessageIdParams, MessageStatus, MethodName, type Organization, PersonFlag, Provider, ReplySummary,
  PullRequestsMatch, Teammate, TeammateIssueList, TeammateLastReply, TeammatePullRequestList, Work, WorkClearParams, WorkingReply, WorkList
} from "@noldova/teamrun.protocol";

import { TodayViewComponent } from "../../src/app/components/today-view/today-view.component";
import { ChatPullRequests } from "../../src/app/services/chat-pull-requests";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ClockService } from "../../src/app/services/clock.service";
import { NeedsYouService } from "../../src/app/services/needs-you.service";
import { OrganizationCatalog } from "../../src/app/services/organization-catalog";
import { OrganizationTabs } from "../../src/app/services/organization-tabs";
import { PersonFlagStoreService } from "../../src/app/services/person-flag-store.service";
import { PushedPullRequests } from "../../src/app/services/pushed-pull-requests";
import { TeammateStatusStoreService } from "../../src/app/services/teammate-status-store.service";
import { Resources } from "../../src/resources";
import { FakeClock } from "./fake-clock.fixture";
import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { PartReads } from "./part-reads.fixture";
import { Required } from "./required.fixture";
import { SampleData } from "./sample-data.fixture";
import { SampleFlags } from "./sample-flags.fixture";
import { TabHost } from "./tab-host.fixture";
import { Wait } from "./wait.fixture";

export class TodayPart {
  public static readonly now: number = Date.parse("2026-12-29T12:00:00.000Z");
  private static readonly people: readonly string[] = ["Builder", "Designer", "Tester", "Writer", "Translator"];
  private static readonly titles: readonly string[] = ["Trail notes", "Hut map", "Release notes", "German texts"];
  private static readonly options: readonly ApprovalOption[] = [new ApprovalOption("yes", "Allow once", ApprovalOutcome.Approved, ApprovalScope.Once),
    new ApprovalOption("no", "Deny", ApprovalOutcome.Denied, ApprovalScope.Once)];
  private static readonly replies: readonly ApprovalOption[] = [
    new ApprovalOption(Resources.answerOptionId, "Answer", ApprovalOutcome.Approved, ApprovalScope.Once),
    new ApprovalOption(Resources.skipOptionId, "Skip", ApprovalOutcome.Denied, ApprovalScope.Once)];

  public readonly context: FakeWindowPartContext = SampleData.createContext();
  public readonly clock: FakeClock = new FakeClock(TodayPart.now);
  public readonly shown: WritableSignal<boolean> = signal(true);
  public readonly active: WritableSignal<boolean> = signal(true);
  public readonly approvals: Map<string, Approval> = new Map();
  public readonly replies: Map<string, Message> = new Map();
  public flags: readonly PersonFlag[] = [];
  public works: WorkList = new WorkList([], []);
  public lastReplies: readonly TeammateLastReply[] = [];
  private fixture: ComponentFixture<TabHost> | null = null;

  public constructor() {
    this.context.answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.project.id
      ? TodayPart.titles.map((u, index) => new Chat(`c${index + 1}`, SampleData.project.id, u, SampleData.timestamp, SampleData.timestamp).toJson()) : [])
      .answer(MethodName.TeammateList, () => TodayPart.people.map(t =>
        new Teammate(t.toLowerCase(), t, null, t === "Translator" ? "a2" : "a1", Harness.Provider, null, null,
          SampleData.timestamp, SampleData.timestamp).toJson()))
      .answer(MethodName.ProviderList, () => [SampleData.provider.toJson(),
        new Provider("a2", "codex", "Texts", "D:\\profiles\\texts", AuthStatus.LoggedOut, null, "1.0",
          SampleData.timestamp, null, SampleData.timestamp).toJson()])
      .answer(MethodName.TeammateLastReplyList, () => this.lastReplies.map(t => t.toJson()))
      .answer(MethodName.MessageListOpen, () => [...this.replies.values()].filter(t => Object.isNull(t.endedAt)).map(t => t.toJson()))
      .answer(MethodName.MessageSummary, t => {
        const { messageId } = MessageIdParams.fromJson(t);
        const message = this.replies.get(messageId) ?? this.flags.filter(u => u.messageId === messageId).map(u => SampleFlags.messageOf(u))[0];
        return Object.isUndefined(message) ? null : ReplySummary.fromMessage(message).toJson();
      })
      .answer(MethodName.ApprovalListPending, () => [...this.approvals.values()].filter(t => t.status === ApprovalStatus.Pending).map(t => t.toJson()))
      .answer(MethodName.ApprovalList, () => [])
      .answer(MethodName.ApprovalDecide, t => {
        const { approvalId, optionId } = ApprovalDecideParams.fromJson(t);
        const decided = Required.of(this.approvals.get(approvalId)).withDecision(optionId, SampleData.timestamp);
        this.approvals.set(approvalId, decided);
        return decided.toJson();
      })
      .answer(MethodName.PersonFlagDone, () => null)
      .answer(MethodName.PullRequestsMatch, () => new PullRequestsMatch([], []).toJson())
      .answer(MethodName.TeammatePullRequestList, () => new TeammatePullRequestList([], [], []).toJson())
      .answer(MethodName.TeammateIssueList, () => new TeammateIssueList([]).toJson())
      .answer(MethodName.WorkList, () => this.works.toJson())
      .answer(MethodName.WorkClear, t => {
        const { replyIds, resultIds } = WorkClearParams.fromJson(t);
        this.works = new WorkList(this.works.replies, this.works.finished.filter(u => !replyIds.includes(u.replyId)),
          this.works.results.filter(u => !resultIds.includes(u.id)));
        return null;
      });
  }

  public static foldAsAtFirst(): void {
    localStorage.removeItem(Resources.closedTodayGroupsStorageKey);
  }

  public static unfoldAll(): void {
    localStorage.setItem(Resources.closedTodayGroupsStorageKey, "[]");
  }

  public static ago(minutes: number): string {
    return new Date(TodayPart.now - minutes * Resources.minuteMilliseconds).toISOString();
  }

  public static finished(id: string, text: string, minutes: number, chatId: string, teammateId: string | null, isFromPerson: boolean = true,
    others: readonly string[] = [], status: MessageStatus = MessageStatus.Completed): Work {
    return new Work(id, `Asked ${id}`, text, isFromPerson, TodayPart.ago(minutes + 5), TodayPart.ago(minutes), chatId, `last-${id}`, status, teammateId,
      [...others, ...Object.isNull(teammateId) ? [] : [teammateId]]);
  }

  public work(id: string, text: string, minutes: number, chatId: string, teammateId: string): WorkingReply {
    this.reply(id, chatId, teammateId, minutes);
    return new WorkingReply(id, "", text, "");
  }

  public reply(id: string, chatId: string, teammateId: string, minutes: number, details: readonly MessageDetail[] = [],
    status: MessageStatus = MessageStatus.Running): Message {
    const at = TodayPart.ago(minutes);
    const reply = new Message(id, chatId, 4, MessageAuthor.Provider, null, status, details, SampleData.provenance, at,
      status === MessageStatus.Pending ? null : at, status === MessageStatus.Completed ? at : null, [], teammateId, teammateId);
    this.replies.set(id, reply);
    return reply;
  }

  public ask(id: string, chatId: string, teammateId: string, words: string, minutes: number, kind: ApprovalKind = ApprovalKind.Command,
    payload: JsonValue = { command: words },
    questions: readonly ApprovalQuestion[] = [], nativeKind: string = Resources.approvalCodexCommandKind, isWhole: boolean = true): Approval {
    this.reply(`r-${id}`, chatId, teammateId, minutes, [], MessageStatus.AwaitingApproval);
    const approval = new Approval(id, `r-${id}`, kind, nativeKind, words, payload,
      kind === ApprovalKind.Question ? TodayPart.replies : TodayPart.options,
      ApprovalStatus.Pending, null, TodayPart.ago(minutes), null, questions, null, isWhole);
    this.approvals.set(id, approval);
    return approval;
  }

  public flag(id: string, chatId: string, teammateId: string, line: string, minutes: number): PersonFlag {
    const flag = new PersonFlag(id, chatId, teammateId, `m-${id}`, 2, line, TodayPart.ago(minutes));
    this.flags = [flag, ...this.flags];
    return flag;
  }

  public async openAsync(width: string = "900px"): Promise<void> {
    SampleFlags.listIn(this.context, ...this.flags);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: this.context }, { provide: ClockService, useValue: this.clock },
      { provide: WindowPartTokens.shown, useValue: this.shown.asReadonly() },
      { provide: WindowPartTokens.activeDocument, useValue: this.active.asReadonly() }, provideMarkdown()] });
    this.fixture = TabHost.open(TodayViewComponent);
    this.element().style.width = width;
    this.element().style.height = "700px";
    const store = ChatStoreService.of(this.context);
    await Wait.until(() => expect([store.loaded(), store.teammates().length, PersonFlagStoreService.of(this.context).flags().length])
      .toEqual([true, TodayPart.people.length, this.flags.length]));
    await this.settleAsync();
    this.clock.advance(Resources.answerLineGuardMilliseconds + 1);
  }

  public async concealAsync(): Promise<void> {
    this.shown.set(false);
    this.active.set(false);
    this.fixture?.componentInstance.conceal();
    await this.settleAsync();
  }

  public async revealAsync(): Promise<void> {
    this.fixture?.componentInstance.reveal();
    this.shown.set(true);
    this.active.set(true);
    await this.settleAsync();
  }

  public close(): void {
    this.fixture?.destroy();
  }

  public release(): void {
    this.fixture?.destroy();
    TodayPart.foldAsAtFirst();
    ChatPullRequests.release(this.context);
    PushedPullRequests.release(this.context);
    OrganizationTabs.release(this.context);
    OrganizationCatalog.release(this.context);
    NeedsYouService.release(this.context);
    TeammateStatusStoreService.release(this.context);
    PersonFlagStoreService.release(this.context);
    ChatStoreService.release(this.context);
  }

  public element(): HTMLElement {
    return PartReads.elementOf(PartReads.elementOf(Required.of(this.fixture).nativeElement).firstElementChild);
  }

  public rows(): readonly HTMLElement[] {
    return [...this.element().querySelectorAll<HTMLElement>("nol-teamrun-today-row")];
  }

  public row(name: string): HTMLElement {
    return Required.of(this.rows().find(t => t.querySelector(".name")?.textContent?.startsWith(name)));
  }

  public texts(): readonly string[] {
    return this.rows().map(t => ["name", "nol-teamrun-today-open", "chat", "time"].map(u => PartReads.text(t, `.${u}`)).join(" | "));
  }

  public headings(): readonly string[] {
    return [...this.element().querySelectorAll(".tasks-toggle")]
      .map(t => [".tasks-title", ".tasks-count", ".tasks-failure"].flatMap(u => PartReads.texts(t, u)).join(" "));
  }

  public buttons(row: HTMLElement): readonly string[] {
    return PartReads.texts(row, ".actions button");
  }

  public button(row: HTMLElement, label: string): HTMLButtonElement {
    return Required.of([...row.querySelectorAll("button")].find(t => t.textContent.trim() === label));
  }

  public async pressAsync(button: HTMLElement): Promise<void> {
    button.focus();
    button.click();
    await this.settleAsync();
  }

  public organize(organizations: readonly Organization[], chats: readonly Chat[]): void {
    this.context.answer(MethodName.OrganizationList, () => organizations.map(t => t.toJson()))
      .answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.project.id
        ? [new Chat("c1", SampleData.project.id, "Trail notes", SampleData.timestamp, SampleData.timestamp).toJson()] : chats.map(u => u.toJson()));
  }

  public endReply(id: string): void {
    const { chatId, teammateId } = Required.of(this.replies.get(id));
    const ended = this.reply(id, chatId, Required.of(teammateId), 0, [], MessageStatus.Completed);
    this.context.emit(EventName.MessageUpdated, ended.toJson());
  }

  public async arriveAsync(approval: Approval): Promise<void> {
    const needs = NeedsYouService.of(this.context).count();
    this.context.emit(EventName.MessageUpdated, Required.of(this.replies.get(approval.messageId)).toJson());
    this.context.emit(EventName.ApprovalCreated, approval.toJson());
    await this.needsAsync(needs + 1);
  }

  public async needsAsync(count: number): Promise<void> {
    await Wait.until(() => expect(NeedsYouService.of(this.context).count()).toBe(count));
    if (!Object.isNull(this.fixture))
      await this.settleAsync();
  }

  public async changeWorksAsync(works: WorkList): Promise<void> {
    const reads = this.context.count(MethodName.WorkList);
    const working = works.replies.map(t => t.id);
    for (const { id } of this.works.replies.filter(t => !working.includes(t.id)))
      this.endReply(id);
    for (const id of working)
      this.context.emit(EventName.MessageUpdated, Required.of(this.replies.get(id)).toJson());
    this.works = works;
    this.context.emit(EventName.WorksChanged, null);
    await Wait.until(() => expect(this.context.count(MethodName.WorkList)).toBeGreaterThan(reads));
    await this.settleAsync();
  }

  public async settleAsync(): Promise<void> {
    const fixture = Required.of(this.fixture);
    await fixture.whenStable();
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    await fixture.whenStable();
  }
}
