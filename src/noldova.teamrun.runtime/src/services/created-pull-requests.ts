/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ToolResult } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import type { IEventSink, ILog } from "@noldova/teamrun.core";
import { CreatedPullRequest, Event, EventName } from "@noldova/teamrun.protocol";

import type { ICreatedPullRequestStore } from "../interfaces/i-created-pull-request-store.js";
import { Resources } from "../resources.js";

export class CreatedPullRequests {
  private readonly chats: ICreatedPullRequestStore;
  private readonly events: IEventSink;
  private readonly log: ILog;
  private readonly clock: () => Date;

  public constructor(chats: ICreatedPullRequestStore, events: IEventSink, log: ILog, clock: () => Date = CreatedPullRequests.now) {
    this.chats = chats;
    this.events = events;
    this.log = log;
    this.clock = clock;
  }

  public async keepAsync(chatId: string, result: ToolResult): Promise<void> {
    let pullRequest: CreatedPullRequest;
    try {
      pullRequest = this.read(chatId, result);
    }
    catch (error) {
      this.log.write(Resources.formatCreatedPullRequestUnread(CreatedPullRequests.messageOf(error)));
      return;
    }
    try {
      if (await this.chats.recordPullRequestAsync(pullRequest))
        this.events.publish(new Event(EventName.PullRequestCreated, pullRequest.toJson()));
    }
    catch (error) {
      this.log.write(Resources.formatCreatedPullRequestUnkept(pullRequest.url, CreatedPullRequests.messageOf(error)));
    }
  }

  private read(chatId: string, result: ToolResult): CreatedPullRequest {
    const [text] = result.content.filter(t => Object.isNull(t.mimeType));
    if (Object.isUndefined(text))
      throw new Error(Resources.createdPullRequestTextMissing);
    const item = JsonReader.parse(text.value);
    const reference = item.readObject(Resources.referenceField);
    const url = item.readNonBlankString(Resources.urlField);
    const branch = item.readObject(Resources.changesField).readNonBlankString(Resources.headBranchField);
    return new CreatedPullRequest(chatId, new URL(url).host,
      `${reference.readNonBlankString(Resources.ownerField)}/${reference.readNonBlankString(Resources.repositoryField)}`,
      reference.readInteger(Resources.numberField), branch, url, this.clock().toISOString());
  }

  private static messageOf(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }

  private static now(): Date {
    return new Date();
  }
}
