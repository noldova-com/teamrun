/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Event, EventName, type PullRequestTextParams, TeammateIssueList } from "@noldova/teamrun.protocol";

import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { ITeammateIssuesService } from "../../interfaces/i-teammate-issues.service.js";
import type { DatabaseContext } from "../database-context.js";

export class TeammateIssuesService implements ITeammateIssuesService {
  private readonly context: DatabaseContext;
  private readonly events: IEventSink;

  public constructor(context: DatabaseContext, events: IEventSink) {
    this.context = context;
    this.events = events;
  }

  public async listAsync(): Promise<TeammateIssueList> {
    return new TeammateIssueList(await this.context.issues.listAsync(), await this.context.issues.listUnreadCommitsAsync(Date.now()));
  }

  public async saveTextAsync(params: PullRequestTextParams): Promise<void> {
    if (await this.context.issues.saveTextAsync(params, new Date().toISOString()))
      this.events.publish(new Event(EventName.TeammateIssuesChanged, null));
  }

  public async settleAsync(params: TeammateIssueList): Promise<void> {
    await this.context.issues.settleAsync(params);
  }
}
