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
  EventName, type Message, MessageStatus, MethodName, PlanStepStatus, ReplyPlan, type Work, WorkClearParams, WorkList
} from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { FinishedRow } from "../models/finished-row";
import { WorkingRow } from "../models/working-row";
import { ChatStoreService } from "./chat-store.service";
import { ClockService } from "./clock.service";
import { EngineResync } from "./engine-resync";

@Injectable()
export class WorkStoreService {
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly clock: ClockService = inject(ClockService);
  private readonly steps: WeakMap<Message, string | null> = new WeakMap();
  private readonly seenAt: WritableSignal<number> = signal(0);
  private readonly listSignal: WritableSignal<WorkList | null> = signal(null);
  private readonly failedSignal: WritableSignal<boolean> = signal(false);
  private readonly asking: Signal<ReadonlySet<string>> = computed(() => new Set([...this.store.pendingApprovals().map(t => t.messageId),
    ...this.store.workingReplies().filter(t => t.status === MessageStatus.AwaitingApproval).map(t => t.id)]));
  private readonly graceEnd: Signal<number | null> = computed(() => {
    const list = this.listSignal();
    const starts = Object.isNull(list) ? [] : this.unlisted(list.working).map(t => Date.parse(t.createdAt)).filter(t => !this.isPastGrace(t));
    return starts.length === 0 ? null : Math.min(...starts) + Resources.unlistedReplyMilliseconds + 1;
  });
  private version: number = 0;
  private isFollowing: boolean = false;
  private reading: Promise<void> | null = null;

  public readonly isRead: Signal<boolean> = computed(() => !Object.isNull(this.listSignal()));
  public readonly isFailed: Signal<boolean> = this.failedSignal.asReadonly();
  public readonly working: Signal<readonly WorkingRow[]> = computed(() => {
    const replies = new Map(this.store.workingReplies().map(t => [t.id, t]));
    const all = this.listSignal()?.working ?? [];
    const works = this.known(all).filter(t => !this.waitsForPerson(t, replies));
    const own = works.filter(t => t.isFromPerson).map(t => this.rowOf(t, replies));
    const others = works.filter(t => !t.isFromPerson).map(t => this.rowOf(t, replies));
    const several = others.filter((t, index) => others.findIndex(u => u.teammateId === t.teammateId) === index)
      .map(t => WorkingRow.ofTeammate(t, others.filter(u => u.teammateId === t.teammateId)));
    return [...own, ...several, ...this.unlisted(all).filter(t => this.isPastGrace(Date.parse(t.createdAt))).map(t => WorkingRow.ofReply(t, this.readStep(t)))]
      .toSorted((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
  }, { equal: WorkingRow.sameAll });
  public readonly finished: Signal<readonly FinishedRow[]> = computed(() => FinishedRow.ofAll(this.known(this.listSignal()?.finished ?? [])));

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
    inject(DestroyRef).onDestroy(() => {
      follow.destroy();
      grace.destroy();
    });
  }

  public read(): Promise<void> {
    this.version++;
    if (Object.isNull(this.reading) && this.isFollowing)
      this.reading = this.readAsync();
    return this.reading ?? Promise.resolve();
  }

  public async clearAsync(replyIds: readonly string[]): Promise<void> {
    await this.context.requestAsync(Resources.formatQualifiedName(MethodName.WorkClear), new WorkClearParams(replyIds).toJson());
    await this.read();
  }

  private unlisted(works: readonly Work[]): readonly Message[] {
    const listed = new Set(works.flatMap(t => t.openReplyIds));
    return this.store.workingReplies().filter(t => !listed.has(t.id) && !this.asking().has(t.id) && !Object.isNull(this.store.conversation(t.chatId)));
  }

  private isPastGrace(createdAt: number): boolean {
    return createdAt < this.seenAt() - Resources.unlistedReplyMilliseconds;
  }

  private rowOf(work: Work, replies: ReadonlyMap<string, Message>): WorkingRow {
    const reply = this.runningOf(work, replies);
    return WorkingRow.ofWork(work, reply, Object.isNull(reply) ? null : this.readStep(reply));
  }

  private runningOf(work: Work, replies: ReadonlyMap<string, Message>): Message | null {
    const running = work.openReplyIds.map(t => replies.get(t)).filter(t => !Object.isUndefined(t))
      .filter(t => !this.asking().has(t.id) && !Object.isNull(this.store.conversation(t.chatId)));
    return running.findLast(t => !Object.isNull(this.readStep(t))) ?? running.at(-1) ?? null;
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

  private known(works: readonly Work[]): readonly Work[] {
    return works.filter(t => !Object.isNull(this.store.conversation(t.chatId)));
  }

  private waitsForPerson(work: Work, replies: ReadonlyMap<string, Message>): boolean {
    const open = work.openReplyIds.filter(t => replies.has(t) || this.asking().has(t));
    return open.length > 0 && open.every(t => this.asking().has(t));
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
