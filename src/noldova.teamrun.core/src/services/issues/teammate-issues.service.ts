/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ErrorCode, Event, EventName, type PullRequestTextParams, type TeammateIssueGiveParams, TeammateIssueList } from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { ITeammateIssuesService } from "../../interfaces/i-teammate-issues.service.js";
import { IssueAddress } from "../../models/issue-address.js";
import { Resources } from "../../resources.js";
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

  public async giveAsync(params: TeammateIssueGiveParams): Promise<void> {
    const address = IssueAddress.parse(params.issue);
    if (Object.isNull(address))
      throw new ServiceException(ErrorCode.InvalidParams, Resources.unknownIssueMessage);
    const now = new Date().toISOString();
    if (Object.isNull(params.teammateId)) {
      if (!await this.context.issues.takeAsync(address, now, params.seenTeammateId))
        throw new ServiceException(ErrorCode.NotFound, Resources.formatIssueNotGiven(address.path, address.number));
    }
    else if (!await this.context.issues.giveAsync(address, params.teammateId, now, params.seenTeammateId))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatTeammateNotFound(params.teammateId), [params.teammateId]);
    this.events.publish(new Event(EventName.TeammateIssuesChanged, null));
  }

  public async settleAsync(params: TeammateIssueList): Promise<void> {
    await this.context.issues.settleAsync(params);
  }
}
