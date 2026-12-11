/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";
import { FailureCode } from "@noldova/desktop.protocol";
import { RuntimeRequestException } from "@noldova/desktop.window";
import { HostChanges, HostItem, HostPerson, HostReference, ReferenceKind, ReferenceState, ReviewDecision } from "@noldova/git.hosting.protocol";
import { CreatedPullRequest, Message, MessageAuthor, MessageStatus } from "@noldova/teamrun.protocol";

import { ChatPullRequest } from "../../src/app/models/chat-pull-request";
import type { ChatPullRequestList } from "../../src/app/models/chat-pull-request-list";
import { SampleData } from "./sample-data.fixture";

export class PullRequestSamples {
  public static readonly changes: HostChanges = new HostChanges(5, 2, 3, "feature", "main", "a".repeat(40));

  public static item(repository: string, number: number, state: ReferenceState, createdAt: number = number,
    changes: HostChanges = PullRequestSamples.changes): HostItem {
    const isClosed = state === ReferenceState.Merged || state === ReferenceState.Closed;
    return new HostItem(new HostReference("git-github", "noldova-com", repository, number), ReferenceKind.PullRequest, state, `Change ${number}`,
      `https://github.com/noldova-com/${repository}/pull/${number}`, new HostPerson("dev", null, null), createdAt, isClosed ? createdAt + 1 : null, 0,
      changes);
  }

  public static chatPullRequest(number: number, state: ReferenceState): ChatPullRequest {
    return new ChatPullRequest(PullRequestSamples.item("app", number, state), null, ReviewDecision.Waiting);
  }

  public static created(chatId: string, repository: string, number: number, branch: string, at: string = "2026-12-11T08:00:00.000Z"): CreatedPullRequest {
    const url = `https://github.com/noldova-com/${repository}/pull/${number}`;
    return new CreatedPullRequest(chatId, "github.com", `noldova-com/${repository}`, number, branch, url, at);
  }

  public static names(list: ChatPullRequestList): readonly string[] {
    return list.items.map(t => `${t.item.reference.repository} ${t.item.reference.number}`);
  }

  public static failure(message: string): RuntimeRequestException {
    return new RuntimeRequestException(FailureCode.Internal, message);
  }

  public static fault(): Promise<JsonValue> {
    return Promise.reject(new TypeError("The answer is not a function."));
  }

  public static replyEnded(chatId: string, id: string): JsonValue {
    return new Message(id, chatId, 1, MessageAuthor.Provider, "m0", MessageStatus.Completed, [], SampleData.provenance, SampleData.timestamp,
      SampleData.timestamp, SampleData.timestamp, [], "t1", "Ada").toJson();
  }
}
