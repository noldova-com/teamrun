/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { runInInjectionContext, signal, type WritableSignal } from "@angular/core";
import { By } from "@angular/platform-browser";
import { type Message, MessageAuthor, MessageStatus } from "@noldova/teamrun.protocol";

import { HistoryComponent } from "../../src/app/components/history/history.component";
import { HistoryMessageComponent } from "../../src/app/components/history-message/history-message.component";
import type { HeaderGroups } from "../../src/app/models/header-groups";
import type { NameFolds } from "../../src/app/models/name-folds";
import type { ReplyPart } from "../../src/app/models/reply-part";
import { ReplyTools } from "../../src/app/models/reply-tools";
import type { SourceRows } from "../../src/app/models/source-rows";
import type { WorkRun } from "../../src/app/models/work-run";
import { Resources } from "../../src/resources";
import type { OtherChatsFeed } from "./other-chats-feed.fixture";
import { Required } from "./required.fixture";
import { StepsSpeaker } from "./steps-speaker.fixture";

export class StepsModel {
  private readonly part: WritableSignal<ReplyPart | null> = signal(null);
  private readonly rows: SourceRows;
  private readonly groups: HeaderGroups;
  private readonly folds: NameFolds;
  private readonly tools: ReplyTools;

  public constructor(feed: OtherChatsFeed) {
    const history = feed.view.fixture().componentInstance;
    if (!(history instanceof HistoryComponent))
      throw new TypeError("The chat isn't drawn by the history.");
    this.rows = Required.of(history["rows"]());
    this.groups = Required.of(history["headerGroups"]());
    this.folds = Required.of(history["nameFolds"]());
    const { injector } = Required.of(feed.view.fixture().debugElement.query(By.directive(HistoryMessageComponent)));
    this.tools = runInInjectionContext(injector, () => new ReplyTools(this.part, signal(this.rows)));
  }

  public speakersIn(start: number, end: number): readonly string[] {
    const { work } = this.rows;
    const messages = this.rows.source.held.slice(start, end);
    const parts = new Set(messages.filter(t => t.author === MessageAuthor.Provider && Object.isNull(work.runOf(t))).map(t => this.groups.partOf(t)));
    const spoken = new Set<ReplyPart>();
    const speakers: string[] = [];
    for (const message of messages) {
      const run = work.lineOf(message);
      if (!Object.isNull(run) && run.first === message && !this.folds.hidesLine(run) && !work.isOnReplyAbove(message) && work.drawsLine(message)) {
        const part = this.groups.partUnder(run);
        if (!Object.isNull(part))
          spoken.add(part);
        speakers.push(this.lineText(run, part, messages));
      }
      const part = [...parts].find(t => t.isNamedBy(message));
      if (!Object.isUndefined(part)) {
        spoken.add(part);
        speakers.push(this.textOf(message.id, part, StepsModel.runningOf(part.workers)));
      }
    }
    return [...speakers, ...[...parts].filter(t => !spoken.has(t)).map(t => `no row speaks for ${t.members.map(u => u.id).join(", ")}`)];
  }

  public countsIn(start: number, end: number): readonly string[] {
    const { work } = this.rows;
    const messages = this.rows.source.held.slice(start, end);
    const parts = [...new Set(messages.filter(t => t.author === MessageAuthor.Provider && Object.isNull(work.runOf(t))).map(t => this.groups.partOf(t)))];
    return messages.flatMap(message => parts.some(t => t.isNamedBy(message)) ? [`${message.id}: ${this.receivedOf(message)}`] : []);
  }

  private receivedOf(message: Message): string {
    return this.folds.countsOf(message).flatMap(t => t.split(Resources.workSeparator)).filter(t => t.includes(Resources.groupedFrom)).join(", ");
  }

  private lineText(run: WorkRun, part: ReplyPart | null, messages: readonly Message[]): string {
    const { work } = this.rows;
    const workers = part?.workers ?? [];
    const last = Math.max(...run.messages.map(t => t.sequence));
    const next = messages.find(t => t.sequence > last && Object.isNull(work.runOf(t)));
    const worked = work.workedIn(run, workers);
    return this.textOf(`line above ${next?.id ?? "the end"}`, part, work.workingIn(run, workers).map(t => t.id),
      Object.isNull(worked) ? String.empty : Resources.formatDuration(worked), work.endedIn(run, workers));
  }

  private textOf(owner: string, part: ReplyPart | null, running: readonly string[], workedFor: string | null = null, ends: readonly string[] = []): string {
    this.part.set(part);
    const stats = this.tools.stats();
    const counted = Object.isNull(stats) ? [] : [...stats.rows, ...stats.replies].map(t => `${t.label.replace("\u202f", " ")}: ${t.value}`);
    return new StepsSpeaker(owner, this.tools.messages().map(t => t.id), running,
      this.tools.isCopyable() ? this.tools.copyText() : null, counted, workedFor, ends).text;
  }

  private static runningOf(messages: readonly Message[]): readonly string[] {
    return messages.filter(t => [MessageStatus.Running, MessageStatus.AwaitingApproval].includes(t.status)).map(t => t.id);
  }
}
