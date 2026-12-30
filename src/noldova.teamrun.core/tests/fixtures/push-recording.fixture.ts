/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import type { JsonObject } from "@noldova/context.json";
import { PushRecorder, TurnDetail } from "@noldova/teamrun.core";
import { type Chat, DetailKind, Harness, Message, MessageAuthor, MessageDetail, MessageListParams, MessageSendParams, MethodName, PullRequestCommits,
  PullRequestHead, PullRequestsMatch, PullRequestsMatchParams, Request, RequestedSettings, type Teammate,
  TeammateCreateParams } from "@noldova/teamrun.protocol";

import type { CoreHost } from "./core-host.fixture.js";
import { FakePushRemotes } from "./fake-push-remotes.fixture.js";
import { Listed } from "./listed.fixture.js";
import { PushedClone } from "./pushed-clone.fixture.js";

export class PushRecording {
  public static async teammateAsync(host: CoreHost, name: string): Promise<Teammate> {
    return await host.teammates.createAsync(new TeammateCreateParams(name, `${name}'s role`, (await host.providerOfAsync()).id, Harness.Provider, null, null));
  }

  public static recorderOf(host: CoreHost, remotes: FakePushRemotes = new FakePushRemotes()): PushRecorder {
    return new PushRecorder(host.context, host.messages, remotes, host.events, host.log);
  }

  public static async askAsync(host: CoreHost, chat: Chat, text: string, teammate: Teammate | null, details: readonly TurnDetail[],
    pushWhileRunning: (() => void) | null = null): Promise<Message> {
    host.adapter.holdTurn = async () => {
      for (const [index, detail] of details.entries()) {
        if (index === details.length / 2)
          pushWhileRunning?.();
        await host.adapter.lastListener?.onDetailAsync(detail);
      }
    };
    return await PushRecording.askHeldAsync(host, chat, text, teammate);
  }

  public static async askHeldAsync(host: CoreHost, chat: Chat, text: string, teammate: Teammate | null = null): Promise<Message> {
    await host.engine.sendAsync(Object.isNull(teammate)
      ? await host.askAsync(new MessageSendParams(chat.id, text, null, null), new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id)
      : new MessageSendParams(chat.id, text, null, null, [], [teammate.id]));
    await host.engine.waitForIdle();
    return Listed.at((await host.messages.listAsync(new MessageListParams(chat.id, null))).filter(t => t.author === MessageAuthor.Provider), -1);
  }

  public static ended(command: string, id: string, extra: JsonObject = {}): readonly TurnDetail[] {
    return [new TurnDetail(DetailKind.Command, command, { command, status: "inProgress", ...extra }, id),
      new TurnDetail(DetailKind.Command, command, { command, status: "completed", ...extra }, id)];
  }

  public static withoutTeammate(reply: Message): Message {
    return new Message(reply.id, reply.chatId, reply.sequence, reply.author, reply.inReplyTo, reply.status, reply.details, reply.provenance,
      reply.createdAt, reply.startedAt, reply.endedAt);
  }

  public static startedWith(reply: Message, first: Message): Message {
    const { createdAt } = Listed.at(first.details, 0);
    return reply.withDetails(reply.details.map(t => new MessageDetail(t.sequence, t.kind, t.text, t.payload, createdAt, t.parentSequence,
      t.clips, t.cuts, t.endedAt)));
  }

  public static movedTo(reply: Message, from: string, to: string): Message {
    return reply.withDetails(reply.details.map(t => new MessageDetail(t.sequence, t.kind, t.text, t.payload, from, t.parentSequence, t.clips, t.cuts,
      Object.isNull(t.endedAt) ? null : to)));
  }

  public static async messageIdsAsync(host: CoreHost): Promise<readonly string[]> {
    return (await host.context.database.connection.queryAsync(new SqlQuery("SELECT id FROM messages ORDER BY id"))).map(t => t.readString("id"));
  }

  public static async pushesAsync(host: CoreHost): Promise<string> {
    return (await host.context.database.connection.queryAsync(new SqlQuery("SELECT path, branch FROM branchPushes ORDER BY path, branch")))
      .map(t => `${t.readString("path")}:${t.readString("branch")}`).join();
  }

  public static async matchAsync(host: CoreHost, path: string, ...opened: readonly PullRequestCommits[]): Promise<PullRequestsMatch> {
    return await PushRecording.matchAfterAsync(host, path, null, ...opened);
  }

  public static async matchForkAsync(host: CoreHost, path: string, forkPath: string, ...opened: readonly PullRequestCommits[]): Promise<PullRequestsMatch> {
    return await PushRecording.sendAsync(host, new PullRequestsMatchParams("github.com", path, opened, null, forkPath));
  }

  public static async matchAfterAsync(host: CoreHost, path: string, after: string | null,
    ...opened: readonly PullRequestCommits[]): Promise<PullRequestsMatch> {
    return await PushRecording.sendAsync(host, new PullRequestsMatchParams("github.com", path, opened, after));
  }

  public static openedOf(number: number, branch: string, headCommit: string = PushedClone.commit): PullRequestCommits {
    return new PullRequestCommits(new PullRequestHead(number, branch, `https://github.com/pull/${number}`), [headCommit], false);
  }

  public static wholeOf(number: number, branch: string, ...commitIds: readonly string[]): PullRequestCommits {
    return new PullRequestCommits(PushRecording.openedOf(number, branch).head, commitIds, true);
  }

  public static async owedAsync(host: CoreHost): Promise<string> {
    return (await host.context.database.connection.queryAsync(new SqlQuery("SELECT messageId FROM owedPushes ORDER BY messageId")))
      .map(t => t.readString("messageId")).join();
  }

  private static async sendAsync(host: CoreHost, params: PullRequestsMatchParams): Promise<PullRequestsMatch> {
    return PullRequestsMatch.fromJson((await host.dispatcher.dispatch(new Request("1", MethodName.PullRequestsMatch, params.toJson()))).payload);
  }
}
