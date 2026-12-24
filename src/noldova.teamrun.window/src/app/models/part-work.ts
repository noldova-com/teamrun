/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { computed, type Signal } from "@angular/core";

import "@noldova/context.core";
import { type Message, MessageAuthor } from "@noldova/teamrun.protocol";

import { SegmentKind } from "../enums/segment-kind";
import { ChatDetails } from "../services/chat-details";
import type { ReplyPart } from "./reply-part";
import type { RowModels } from "./row-models";

export class PartWork {
  private readonly models: RowModels;
  private readonly part: ReplyPart;
  private readonly members: readonly Message[];
  private readonly workers: readonly Message[];
  private readonly own: Message | null;

  public readonly offLine: Signal<readonly Message[]> = computed(() => this.members.filter(t => this.isOffLine(t)));
  public readonly head: Signal<Message> = computed(() => this.offLine().reduce(first => first));
  public readonly working: Signal<readonly Message[]> = computed(() => {
    const head = this.head();
    const inView = new Set(this.models.folds?.repliesInView(this.own ?? this.part.first).map(t => t.id));
    return [head, ...this.workers.filter(t => t.id !== head.id && !inView.has(t.id) && this.isOffLine(t))];
  });
  public readonly followers: Signal<readonly Message[]> = computed(() => this.working().slice(1));
  public readonly active: Signal<readonly Message[]> = computed(() => this.offLine().filter(t => this.models.formatter.isActive(t)));
  public readonly lineRow: Signal<Message> = computed(() => {
    const rows = this.offLine();
    const next = rows.findLastIndex(t => !this.models.formatter.isActive(t)) + 1;
    return rows.slice(0, next + 1).reduce((_, row) => row);
  });
  public readonly live: Signal<Message | null> = computed(() => this.models.formatter.liveIn(this.working()));
  public readonly running: Signal<Message | null> = computed(() =>
    this.models.formatter.liveOf(this.head(), this.offLine().filter(t => this.isOwnLive(t)))
      ?? this.followers().findLast(t => this.isOwnLive(t) && this.models.formatter.isActive(t)) ?? null);
  public readonly hasActivity: Signal<boolean> = computed(() =>
    this.working().some(t => this.models.formatter.segments(t).some(u => u.kind === SegmentKind.Activity)));
  public readonly namedRunner: Signal<Message | null> = computed(() =>
    this.members.find(t => this.models.formatter.isActive(t) && this.hasRow(t) && !this.joins(t)) ?? null);
  public readonly lastShown: Signal<Message> = computed(() => this.lastVisible(t => !this.isJoinedStart(t) || this.hasVisibleDetails(t)));
  public readonly lastOfOwn: Signal<Message> = computed(() => this.lastVisible(t => !this.isJoinedStart(t)));
  private readonly startAt: Signal<number> = computed(() => {
    const start = this.offLine().find(t => this.startsRow(t));
    return Object.isUndefined(start) ? -1 : this.working().indexOf(start);
  });

  public constructor(models: RowModels, part: ReplyPart, members: readonly Message[], workers: readonly Message[], own: Message | null) {
    this.models = models;
    this.part = part;
    this.members = members;
    this.workers = workers;
    this.own = own;
  }

  public isFor(message: Message): boolean {
    return this.members.includes(message) && this.isOffLine(message) && this.isOwnLive(message);
  }

  public workersFrom(message: Message): readonly Message[] {
    const working = this.working();
    const start = this.startAt();
    const place = working.findIndex(t => t.id === message.id);
    if (start > place)
      return working.slice(0, start);
    return start >= 0 && start < place ? working.slice(place) : working;
  }

  public startsRow(message: Message): boolean {
    return this.hasRow(message) && this.part.first.id === message.id;
  }

  public joins(message: Message): boolean {
    return this.models.headers?.joins(message) ?? this.models.groups?.continues(message) === true;
  }

  public hasVisibleDetails(message: Message): boolean {
    return message.details.some(t => !this.models.formatter.isUnseenNote(t));
  }

  private lastVisible(counts: (message: Message) => boolean): Message {
    return this.members.reduce((last, t) => !counts(t) || this.models.activity?.isBlank(t.id) === true || this.models.folds?.hides(t) === true ? last : t);
  }

  private isJoinedStart(message: Message): boolean {
    return this.part.joinedStart?.reply === message;
  }

  private hasRow(message: Message): boolean {
    return message.author !== MessageAuthor.User && this.models.activity?.isBlank(message.id) !== true && this.models.rows?.isEmptyReply(message) !== true;
  }

  private isOffLine(message: Message): boolean {
    const { rows } = this.models;
    return message.id === this.own?.id || Object.isNull(rows) || ChatDetails.lastTextOnly()
      || !rows.isWork(message) && Object.isNull(rows.work.lineWith(message)) || rows.work.isOnReplyAbove(message);
  }

  private isOwnLive(message: Message): boolean {
    return message.id === this.own?.id || Object.isNull(this.models.rows?.work.lineWith(message) ?? null);
  }
}
