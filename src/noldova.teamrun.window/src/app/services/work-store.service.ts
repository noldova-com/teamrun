/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { computed, effect, inject, Injectable, type Signal, signal, untracked, type WritableSignal } from "@angular/core";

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
  private readonly readAt: WritableSignal<number> = signal(0);
  private readonly listSignal: WritableSignal<WorkList | null> = signal(null);
  private readonly failedSignal: WritableSignal<boolean> = signal(false);
  private readonly asking: Signal<ReadonlySet<string>> = computed(() => new Set([...this.store.pendingApprovals().map(t => t.messageId),
    ...this.store.workingReplies().filter(t => t.status === MessageStatus.AwaitingApproval).map(t => t.id)]));
  private version: number = 0;
  private isFollowing: boolean = false;
  private reading: Promise<void> | null = null;

  public readonly isRead: Signal<boolean> = computed(() => !Object.isNull(this.listSignal()));
  public readonly isFailed: Signal<boolean> = this.failedSignal.asReadonly();
  public readonly working: Signal<readonly WorkingRow[]> = computed(() => {
    const replies = new Map(this.store.workingReplies().map(t => [t.id, t]));
    const all = this.listSignal()?.working ?? [];
    const works = this.known(all).filter(t => !this.waitsForPerson(t));
    const others = works.filter(t => !t.isFromPerson);
    const own = works.filter(t => t.isFromPerson || others.filter(u => u.teammateId === t.teammateId).length === 1)
      .map(t => WorkingRow.ofWork(t, this.stepOf(t.openReplyIds.map(u => replies.get(u)).filter(u => !Object.isUndefined(u)))));
    const several = others.filter((t, index) => others.findIndex(u => u.teammateId === t.teammateId) === index).flatMap(t => {
      const pieces = others.filter(u => u.teammateId === t.teammateId);
      return pieces.length === 1 ? [] : [WorkingRow.ofSeveral(t, pieces)];
    });
    return [...own, ...several, ...this.unlisted(all).map(t => WorkingRow.ofReply(t, this.stepOf([t])))]
      .toSorted((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
  }, { equal: WorkingRow.sameAll });
  public readonly finished: Signal<readonly FinishedRow[]> = computed(() => FinishedRow.ofAll(this.known(this.listSignal()?.finished ?? [])));

  public constructor() {
    const isShown = inject(WindowPartTokens.shown);
    effect(onCleanup => {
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
    return this.store.workingReplies().filter(t => !listed.has(t.id) && !this.asking().has(t.id) && !Object.isNull(this.store.conversation(t.chatId))
      && Date.parse(t.createdAt) < this.readAt() - Resources.unlistedReplyMilliseconds);
  }

  private stepOf(replies: readonly Message[]): string | null {
    return replies.map(t => this.readStep(t)).findLast(t => !Object.isNull(t)) ?? null;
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

  private waitsForPerson(work: Work): boolean {
    return work.openReplyIds.length > 0 && work.openReplyIds.every(t => this.asking().has(t));
  }

  private async readAsync(): Promise<void> {
    try {
      for (let read = -1; read !== this.version && this.isFollowing;) {
        read = this.version;
        const list = await this.listAsync();
        this.failedSignal.set(Object.isNull(list));
        if (!Object.isNull(list)) {
          this.listSignal.set(list);
          this.readAt.set(this.clock.now());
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
