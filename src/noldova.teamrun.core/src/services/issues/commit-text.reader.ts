/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Event, EventName } from "@noldova/teamrun.protocol";

import type { IEventListener } from "../../interfaces/i-event-listener.js";
import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IPushRemotes } from "../../interfaces/i-push-remotes.js";
import type { ITimer } from "../../interfaces/i-timer.js";
import type { UnreadPush } from "../../models/unread-push.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import { NodeTimer } from "../node-timer.js";
import { StepPace } from "../step-pace.js";

export class CommitTextReader implements IEventListener {
  private readonly context: DatabaseContext;
  private readonly remotes: IPushRemotes;
  private readonly events: IEventSink;
  private readonly log: ILog;
  private readonly signal: AbortSignal;
  private readonly timer: ITimer;
  private readonly pace: StepPace;
  private isQueued: boolean = false;
  private work: Promise<void> = Promise.resolve();

  public constructor(context: DatabaseContext, remotes: IPushRemotes, events: IEventSink, log: ILog, signal: AbortSignal, timer: ITimer = new NodeTimer()) {
    this.context = context;
    this.remotes = remotes;
    this.events = events;
    this.log = log;
    this.signal = signal;
    this.timer = timer;
    this.pace = new StepPace(timer);
  }

  public onEvent(event: Event): void {
    if (event.name === EventName.BranchPushed)
      this.queue();
  }

  public async whenIdleAsync(): Promise<void> {
    await this.work;
  }

  public async runAsync(): Promise<void> {
    try {
      while (!this.signal.aborted) {
        this.queue();
        await this.whenIdleAsync();
        await this.timer.delayAsync(this.remotes.isReady ? Resources.owedPushesWait : Resources.pushRemotesWait, this.signal);
      }
    }
    catch (error) {
      if (!this.signal.aborted)
        this.log.write(Resources.formatCommitTextsNotRead(Resources.formatFailureKind(error)));
    }
  }

  private queue(): void {
    if (this.isQueued)
      return;
    this.isQueued = true;
    this.work = this.work.then(async () => {
      this.isQueued = false;
      try {
        await this.readAsync();
      }
      catch (error) {
        this.log.write(Resources.formatCommitTextsNotRead(Resources.formatDatabaseFailure(error)));
      }
    });
  }

  private async readAsync(): Promise<void> {
    const listed = await this.context.issues.listUnreadPushesAsync(Date.now());
    const tried: string[] = [];
    const unread: string[] = [];
    let isNamed = false;
    try {
      for (const push of this.remotes.hasMessages ? listed : []) {
        if (this.signal.aborted)
          return;
        const started = performance.now();
        const messages = await this.messagesOfAsync(push);
        if (Object.isNull(messages))
          unread.push(push.id);
        else
          isNamed = await this.context.issues.savePushTextAsync(push, messages) || isNamed;
        tried.push(push.id);
        await this.pace.restAsync(performance.now() - started, this.signal);
      }
    }
    finally {
      if ((this.context.issues.noteReadPushes(listed, tried, unread) || isNamed) && !this.signal.aborted)
        this.events.publish(new Event(EventName.TeammateIssuesChanged, null));
    }
  }

  private async messagesOfAsync(push: UnreadPush): Promise<readonly string[] | null> {
    try {
      return await this.remotes.readMessagesAsync(push.folder, push.remote, push.branch, push.commitId, push.previousCommitId) ?? [];
    }
    catch (error) {
      this.log.write(Resources.formatCommitTextUnread(push.folder, Resources.formatFailureKind(error)));
      return null;
    }
  }
}
