/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { computed, DestroyRef, effect, EnvironmentInjector, inject, Injectable, type Signal, signal, untracked, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import { JsonException } from "@noldova/context.json";
import { type IWindowPartContext, RuntimeRequestException, WindowPartTokens } from "@noldova/desktop.window";
import {
  EventName, type Message, MessageStatus, MethodName, PlanStepStatus, ReplyPlan, WorkClearParams, type WorkingReply, WorkList
} from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { FinishedRow } from "../models/finished-row";
import { SameList } from "../models/same-list";
import { WorkWords } from "../models/work-words";
import { WorkingRow } from "../models/working-row";
import { ChatStoreService } from "./chat-store.service";
import { ClockService } from "./clock.service";
import { EngineResync } from "./engine-resync";
import { TeammateOpenIssues } from "./teammate-open-issues";

@Injectable()
export class WorkStoreService {
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly clock: ClockService = inject(ClockService);
  private readonly issues: TeammateOpenIssues = TeammateOpenIssues.of(this.context);
  private readonly steps: WeakMap<Message, string | null> = new WeakMap();
  private readonly seenAt: WritableSignal<number> = signal(0);
  private readonly unread: WorkList = new WorkList([], []);
  private readonly listSignal: WritableSignal<WorkList> = signal(this.unread);
  private readonly failedSignal: WritableSignal<boolean> = signal(false);
  private readonly asking: Signal<ReadonlySet<string>> = computed(() => new Set([...this.store.pendingApprovals().map(t => t.messageId),
    ...this.store.workingReplies().filter(t => t.status === MessageStatus.AwaitingApproval).map(t => t.id)]));
  private readonly running: Signal<readonly Message[]> = computed(() =>
    this.store.workingReplies().filter(t => !this.asking().has(t.id) && !Object.isNull(this.store.conversation(t.chatId))));
  private readonly words: Signal<ReadonlyMap<string, WorkingReply>> = computed(() => new Map(this.listSignal().replies.map(t => [t.id, t])));
  private readonly teammateIds: Signal<readonly string[]> = computed(() =>
    [...new Set(this.running().map(t => t.teammateId).filter(t => !Object.isNull(t)))].toSorted(), { equal: SameList.of });
  private readonly graceEnd: Signal<number | null> = computed(() => {
    const starts = this.running().filter(t => this.isRead() && !this.words().has(t.id)).map(t => Date.parse(t.createdAt)).filter(t => !this.isPastGrace(t));
    return starts.length === 0 ? null : Math.min(...starts) + Resources.unlistedReplyMilliseconds + 1;
  });
  private version: number = 0;
  private isFollowing: boolean = false;
  private reading: Promise<void> | null = null;

  public readonly isRead: Signal<boolean> = computed(() => this.listSignal() !== this.unread);
  public readonly isFailed: Signal<boolean> = this.failedSignal.asReadonly();
  public readonly working: Signal<readonly WorkingRow[]> = computed(() => this.running()
    .filter(t => this.words().has(t.id) || this.isPastGrace(Date.parse(t.createdAt))).map(t => new WorkingRow(t, this.textOf(t)))
    .toSorted((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt)), { equal: WorkingRow.sameAll });
  public readonly finished: Signal<readonly FinishedRow[]> = computed(() => {
    const { finished, results } = this.listSignal();
    const replyIds = new Set<string | null>(finished.map(t => t.replyId));
    const checks = new Map(results.map(t => [t.messageId, t]));
    const others = results.filter(t => !replyIds.has(t.messageId));
    return [...finished.map(t => FinishedRow.ofWork(t, checks.get(t.replyId))), ...others.map(t => FinishedRow.ofResult(t))]
      .filter(t => !Object.isNull(this.store.conversation(t.chatId))).toSorted((a, b) => Date.parse(b.endedAt) - Date.parse(a.endedAt));
  });

  public constructor() {
    const isShown = inject(WindowPartTokens.shown);
    const environment = inject(EnvironmentInjector);
    const follow = effect(onCleanup => {
      if (!isShown())
        return;
      const releases = [
        ...[EventName.WorksChanged, EventName.StateInvalidated].map(t => this.context.onEvent(Resources.formatQualifiedName(t), () => void this.read())),
        EngineResync.on(this.context, () => void this.read())
      ];
      this.isFollowing = true;
      onCleanup(() => {
        this.isFollowing = false;
        for (const release of releases)
          release();
      });
      untracked(() => void this.read());
    }, { injector: environment });
    const grace = effect(onCleanup => {
      const end = isShown() ? this.graceEnd() : null;
      if (!Object.isNull(end))
        onCleanup(this.clock.after(Math.max(0, end - this.clock.now()), () => this.seenAt.set(this.clock.now())));
    }, { injector: environment });
    const followIssues = effect(onCleanup => {
      const teammateIds = isShown() ? this.teammateIds() : [];
      untracked(() => {
        for (const teammateId of teammateIds)
          this.issues.follow(teammateId);
      });
      onCleanup(() => {
        for (const teammateId of teammateIds)
          this.issues.unfollow(teammateId);
      });
    }, { injector: environment });
    inject(DestroyRef).onDestroy(() => {
      follow.destroy();
      followIssues.destroy();
      grace.destroy();
    });
  }

  public read(): Promise<void> {
    this.version++;
    if (Object.isNull(this.reading) && this.isFollowing)
      this.reading = this.readAsync();
    return this.reading ?? Promise.resolve();
  }

  public async clearAsync(rows: readonly FinishedRow[]): Promise<void> {
    const replyIds = rows.map(t => t.replyId).filter(t => !Object.isNull(t));
    const resultIds = rows.map(t => t.resultId).filter(t => !Object.isNull(t));
    await this.context.requestAsync(Resources.formatQualifiedName(MethodName.WorkClear), new WorkClearParams(replyIds, resultIds).toJson());
    await this.read();
  }

  private isPastGrace(createdAt: number): boolean {
    return createdAt < this.seenAt() - Resources.unlistedReplyMilliseconds;
  }

  private textOf(reply: Message): string {
    const words = this.words().get(reply.id);
    const text = this.issues.currentOf(reply.teammateId)?.title ?? this.readStep(reply)
      ?? (Object.isUndefined(words) ? String.empty : WorkWords.ofReply(words.asked, words.said, words.startedWith));
    return text.length > 0 ? text : Resources.workingLabel;
  }

  private readStep(reply: Message): string | null {
    const found = this.steps.get(reply);
    if (!Object.isUndefined(found))
      return found;
    const step = ReplyPlan.ofDetails(reply.details)?.steps.find(t => t.status === PlanStepStatus.InProgress);
    const text = Object.isUndefined(step) ? null : step.activeText ?? step.text;
    this.steps.set(reply, text);
    return text;
  }

  private async readAsync(): Promise<void> {
    try {
      for (let read = -1; read !== this.version && this.isFollowing;) {
        read = this.version;
        const list = await this.listAsync();
        this.failedSignal.set(Object.isNull(list));
        if (!Object.isNull(list)) {
          this.listSignal.set(list);
          this.seenAt.set(this.clock.now());
        }
      }
    }
    finally {
      this.reading = null;
    }
  }

  private async listAsync(): Promise<WorkList | null> {
    try {
      return WorkList.fromJson(await this.context.requestAsync(Resources.formatQualifiedName(MethodName.WorkList), null));
    }
    catch (error) {
      if (error instanceof RuntimeRequestException || error instanceof JsonException)
        return null;
      throw error;
    }
  }
}
