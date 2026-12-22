/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ToolResult } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import { JsonException, JsonReader } from "@noldova/context.json";
import type { IEventSink, ILog } from "@noldova/teamrun.core";
import { CreatedPullRequest, Event, EventName } from "@noldova/teamrun.protocol";

import { CreatedPullRequestUnreadException } from "../exceptions/created-pull-request-unread.exception.js";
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

  public async keepAsync(chatId: string, teammateId: string | null, result: ToolResult): Promise<void> {
    let pullRequest: CreatedPullRequest;
    try {
      pullRequest = this.read(chatId, result);
    }
    catch (error) {
      if (!(error instanceof CreatedPullRequestUnreadException || error instanceof JsonException))
        throw error;
      this.log.write(Resources.formatCreatedPullRequestUnread(error.message));
      return;
    }
    try {
      if (await this.chats.recordPullRequestAsync(pullRequest, teammateId))
        this.events.publish(new Event(EventName.PullRequestCreated, pullRequest.toJson()));
      if (!Object.isNull(teammateId))
        this.events.publish(new Event(EventName.TeammatePullRequestsChanged, null));
    }
    catch (error) {
      if (!CreatedPullRequests.isDatabaseFailure(error))
        throw error;
      this.log.write(Resources.formatCreatedPullRequestUnkept(pullRequest.url, error.message));
    }
  }

  private read(chatId: string, result: ToolResult): CreatedPullRequest {
    const [text] = result.content.filter(t => Object.isNull(t.mimeType));
    if (Object.isUndefined(text))
      throw new CreatedPullRequestUnreadException(Resources.createdPullRequestTextMissing);
    const item = JsonReader.parse(text.value);
    const reference = item.readObject(Resources.referenceField);
    const url = item.readNonBlankString(Resources.urlField);
    const branch = item.readObject(Resources.changesField).readNonBlankString(Resources.headBranchField);
    if (!URL.canParse(url))
      throw new CreatedPullRequestUnreadException(Resources.formatCreatedPullRequestAddressInvalid(url));
    return new CreatedPullRequest(chatId, new URL(url).host,
      `${reference.readNonBlankString(Resources.ownerField)}/${reference.readNonBlankString(Resources.repositoryField)}`,
      reference.readInteger(Resources.numberField), branch, url, this.clock().toISOString());
  }

  private static isDatabaseFailure(error: unknown): error is Error {
    return error instanceof Error && "code" in error && error.code === Resources.sqliteErrorCode;
  }

  private static now(): Date {
    return new Date();
  }
}
