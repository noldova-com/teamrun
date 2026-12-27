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
import { BranchPullRequest, CheckState, HostAccount, HostAccountEntry, HostAccountList, HostChanges, HostCheck, HostItem, HostItemList, HostPerson, HostPullRequestHead,
  HostPullRequestHeads, HostReference, HostReferenceList, HostRepositoryOrigin, HostSignIn, ReferenceKind, ReferenceState,
  RepositoryQuery, ReviewDecision } from "@noldova/git.hosting.protocol";
import { CreatedPullRequest, Message, MessageAuthor, MessageStatus, PullRequestHead, TeammateIssue, TeammatePullRequest } from "@noldova/teamrun.protocol";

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

  public static issue(repository: string, number: number, state: ReferenceState = ReferenceState.Open, title: string = `Issue ${number}`): HostItem {
    return new HostItem(new HostReference("git-github", "noldova-com", repository, number), ReferenceKind.Issue, state, title,
      `https://github.com/noldova-com/${repository}/issues/${number}`, null, number, state === ReferenceState.Open ? null : number + 1, 0, null);
  }

  public static namedIssue(teammateId: string, repository: string, number: number): TeammateIssue {
    return new TeammateIssue(teammateId, "github.com", `noldova-com/${repository}`, number, SampleData.timestamp, SampleData.timestamp);
  }

  public static issuesTogether(parameters: JsonValue): JsonValue {
    return new HostItemList(HostReferenceList.fromJson(parameters).references.map(t => PullRequestSamples.issue(t.repository, t.number))).toJson();
  }

  public static chatPullRequest(number: number, state: ReferenceState): ChatPullRequest {
    return new ChatPullRequest(PullRequestSamples.item("app", number, state), null, ReviewDecision.Waiting, []);
  }

  public static recorded(repository: string, number: number, branch: string, createdAt: string = "1970-01-01T00:00:00.000Z"): TeammatePullRequest {
    return new TeammatePullRequest("t1", "github.com", `noldova-com/${repository}`,
      new PullRequestHead(number, branch, `https://github.com/noldova-com/${repository}/pull/${number}`), createdAt);
  }

  public static heads(repository: string, numbers: readonly number[], hasMore: boolean = false): HostPullRequestHeads {
    return new HostPullRequestHeads(numbers.map(t => new HostPullRequestHead(new HostReference("git-github", "noldova-com", repository, t), `Change ${t}`,
      `https://github.com/noldova-com/${repository}/pull/${t}`, `b${t}`, "main")), hasMore);
  }

  public static noFork(parameters: JsonValue): JsonValue {
    return new HostRepositoryOrigin(RepositoryQuery.fromJson(parameters).path, null).toJson();
  }

  public static answer(item: HostItem, checks: readonly CheckState[] = [], decision: ReviewDecision = ReviewDecision.Waiting): BranchPullRequest {
    return new BranchPullRequest(item, checks.map((t, index) => new HostCheck(`Check ${index + 1}`, t,
      index === 0 ? `https://github.com/noldova-com/app/actions/runs/${item.reference.number}` : null)), decision);
  }

  public static created(chatId: string, repository: string, number: number, branch: string, at: string = "2026-12-11T08:00:00.000Z"): CreatedPullRequest {
    const url = `https://github.com/noldova-com/${repository}/pull/${number}`;
    return new CreatedPullRequest(chatId, "github.com", `noldova-com/${repository}`, number, branch, url, at);
  }

  public static names(list: ChatPullRequestList): readonly string[] {
    return list.items.map(t => `${t.item.reference.repository} ${t.item.reference.number}`);
  }

  public static accounts(...logins: readonly string[]): JsonValue {
    return new HostAccountList(logins.map((t, index) => new HostAccountEntry(index + 1,
      HostSignIn.signedIn(new HostAccount(t, null, null, ["repo"]))))).toJson();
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
