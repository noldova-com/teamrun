/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { IssueRecorder, Resources } from "@noldova/teamrun.core";
import { type Chat, ChatIdParams, DetailKind, Event, EventName, Message, MessageAuthor, MessageDetail, MessageStatus,
  ObservedSettings, Provenance, RequestedSettings, type Teammate } from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";
import { PushRecording } from "../../fixtures/push-recording.fixture.js";
import { RecordedRests } from "../../fixtures/recorded-rests.fixture.js";
import { SecondConnectionReader } from "../../fixtures/second-connection-reader.fixture.js";

class StoppingRest extends RecordedRests {
  private readonly stop: AbortController;

  public constructor(stop: AbortController) {
    super();
    this.stop = stop;
  }

  public override async delayAsync(milliseconds: number): Promise<void> {
    this.stop.abort();
    await super.delayAsync(milliseconds);
  }
}

@TestClass
export class IssueRecorderTests {
  @TestMethod
  public async recordsWhatAMessageNamesToTheTeammateWhoAnswersItAsTheReplyStarts(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const issues = new IssueRecorder(host.context, host.messages, host.events, host.log);
    using _subscription = host.events.subscribe(issues);
    const chat = await host.createChatAsync(await host.openProjectAsync());
    const [bob, ann] = [await PushRecording.teammateAsync(host, "Bob"), await PushRecording.teammateAsync(host, "Ann")];

    await PushRecording.askHeldAsync(host, chat, "@Bob take #12 and app#13", bob);
    await PushRecording.askHeldAsync(host, chat, "@Ann hello", ann);
    await issues.whenIdleAsync();

    Assert.areEqual("Bob #12,Bob app#13", await IssueRecorderTests.namesAsync(host, bob, ann));
    Assert.areEqual(1, host.listener.count(EventName.TeammateIssuesChanged));
  }

  @TestMethod
  public async recordsWhatAMessageThatGoesIntoARunningReplyNames(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const issues = new IssueRecorder(host.context, host.messages, host.events, host.log);
    using _subscription = host.events.subscribe(issues);
    const chat = await host.createChatAsync(await host.openProjectAsync());
    const bob = await PushRecording.teammateAsync(host, "Bob");
    const reply = await PushRecording.askHeldAsync(host, chat, "@Bob go on", bob);

    host.events.publish(new Event(EventName.MessageUpdated, IssueRecorderTests.steered(chat, "m1", "Also #14", reply.id).toJson()));
    host.events.publish(new Event(EventName.MessageUpdated, IssueRecorderTests.steered(chat, "m2", "Also #15", "gone").toJson()));
    host.events.publish(new Event(EventName.MessageUpdated, IssueRecorderTests.steered(chat, "m3", "Also #16", null).toJson()));
    await issues.whenIdleAsync();

    Assert.areEqual("Bob #14", await IssueRecorderTests.namesAsync(host, bob));
  }

  @TestMethod
  public async readsTheMessagesSavedBeforeOnce(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const issues = new IssueRecorder(host.context, host.messages, host.events, host.log, undefined, new RecordedRests());
    const chat = await host.createChatAsync(await host.openProjectAsync());
    const bob = await PushRecording.teammateAsync(host, "Bob");
    for (const number of [1, 2, 3, 4])
      await PushRecording.askHeldAsync(host, chat, `@Bob take #${number}`, bob);
    const reply = await PushRecording.askHeldAsync(host, chat, "@Bob go on", bob);
    await host.messages.insertAsync(IssueRecorderTests.steered(chat, "z1", "Also #5", reply.id, 100));
    await host.messages.insertAsync(PushRecording.withoutTeammate(IssueRecorderTests.reply(chat, bob, "z2", reply.id, "I look at #6")));
    await host.messages.insertAsync(IssueRecorderTests.reply(chat, bob, "z3", "gone", "I look at #7"));

    await issues.runAsync(new AbortController().signal);
    const first = await IssueRecorderTests.namesAsync(host, bob);
    await host.context.database.connection.executeAsync(new SqlQuery("DELETE FROM issueNames"));
    await issues.runAsync(new AbortController().signal);

    Assert.areEqual("Bob #1,Bob #2,Bob #3,Bob #4,Bob #5", first);
    Assert.areEqual("", await IssueRecorderTests.namesAsync(host, bob));
    Assert.areEqual(1, host.listener.count(EventName.TeammateIssuesChanged));
  }

  @TestMethod
  public async namesNothingToATeammateInItsOwnMessage(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const issues = new IssueRecorder(host.context, host.messages, host.events, host.log, undefined, new RecordedRests());
    const chat = await host.createChatAsync(await host.openProjectAsync());
    const bob = await PushRecording.teammateAsync(host, "Bob");
    const reply = await PushRecording.askHeldAsync(host, chat, "@Bob go on", bob);
    await host.messages.insertAsync(IssueRecorderTests.reply(chat, bob, "z2", reply.id, "I look at #6"));
    await host.messages.insertAsync(IssueRecorderTests.reply(chat, bob, "z3", "z2", "Done"));

    await issues.runAsync(new AbortController().signal);

    Assert.areEqual("", await IssueRecorderTests.namesAsync(host, bob));
  }

  @TestMethod
  public async stopsReadingAfterAStepWhenTheAppCloses(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync(await host.openProjectAsync());
    const bob = await PushRecording.teammateAsync(host, "Bob");
    for (const number of [1, 2, 3, 4])
      await PushRecording.askHeldAsync(host, chat, `@Bob take #${number}`, bob);
    const stop = new AbortController();

    await new IssueRecorder(host.context, host.messages, host.events, host.log, undefined, new StoppingRest(stop)).runAsync(stop.signal);
    const first = await IssueRecorderTests.namesAsync(host, bob);
    await new IssueRecorder(host.context, host.messages, host.events, host.log, undefined, new RecordedRests()).runAsync(new AbortController().signal);

    Assert.isTrue(first.startsWith("Bob #1") && !first.includes("#4"), first);
    Assert.areEqual("Bob #1,Bob #2,Bob #3,Bob #4", await IssueRecorderTests.namesAsync(host, bob));
  }

  @TestMethod
  public async readsEachEarlierMessageOnceWithTheReaderItWasGivenWhileChatsAreDeletedAndWritten(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const [deleted, kept] = [await host.createChatAsync(project), await host.createChatAsync(project)];
    const bob = await PushRecording.teammateAsync(host, "Bob");
    for (const [index, chat] of [deleted, kept, kept, deleted].entries())
      await PushRecording.askHeldAsync(host, chat, `@Bob take #${index + 1}`, bob);
    const before = await PushRecording.messageIdsAsync(host);
    const { signal } = new AbortController();
    await using background = new SecondConnectionReader(host.directory.path, async () => {
      if (background.counts.length > 1)
        return;
      await host.chats.deleteAsync(new ChatIdParams(deleted.id));
      await PushRecording.askHeldAsync(host, kept, "@Bob take #5", bob);
    });

    await new IssueRecorder(host.context, host.messages, host.events, host.log, background, new RecordedRests()).runAsync(signal);

    const later = (await PushRecording.messageIdsAsync(host)).filter(t => t > Listed.at(before, 4));
    Assert.areEqual("Bob #2,Bob #3,Bob #5", await IssueRecorderTests.namesAsync(host, bob));
    Assert.areEqual("5,3,0", background.counts.join());
    Assert.areEqual([...before.slice(0, 5), ...later].join(), background.batches.flat().map(t => t.readString("id")).join());
    Assert.isTrue(background.statements.every(t => t === Resources.selectEarlierIssueMessages) && background.signals.every(t => t === signal));
  }

  @TestMethod
  public async leavesTheEarlierMessagesToTheNextStartWithoutALogLineWhenTheAppClosesDuringARead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync(await host.openProjectAsync());
    const bob = await PushRecording.teammateAsync(host, "Bob");
    await PushRecording.askHeldAsync(host, chat, "@Bob take #1", bob);
    const stop = new AbortController();
    await using background = new SecondConnectionReader(host.directory.path, () => Promise.resolve(stop.abort()));

    await new IssueRecorder(host.context, host.messages, host.events, host.log, background, new RecordedRests()).runAsync(stop.signal);
    const stopped = await IssueRecorderTests.namesAsync(host, bob);
    await new IssueRecorder(host.context, host.messages, host.events, host.log, undefined, new RecordedRests()).runAsync(new AbortController().signal);

    Assert.areEqual("|Bob #1", [stopped, await IssueRecorderTests.namesAsync(host, bob)].join("|"));
    Assert.isFalse(host.log.lines.some(t => t.startsWith("Reading the issues earlier messages name stopped")), host.log.lines.join("\n"));
  }

  @TestMethod
  public async saysInTheLogWhatCouldNotBeRecorded(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const issues = new IssueRecorder(host.context, host.messages, host.events, host.log);
    using _subscription = host.events.subscribe(issues);
    const chat = await host.createChatAsync(await host.openProjectAsync());
    const bob = await PushRecording.teammateAsync(host, "Bob");
    await host.context.database.connection.executeAsync(new SqlQuery("DROP TABLE issueNames"));

    await PushRecording.askHeldAsync(host, chat, "@Bob take #1", bob);
    await issues.whenIdleAsync();
    await issues.runAsync(new AbortController().signal);

    Assert.isTrue(host.log.lines.some(t => t.startsWith("The issues the message ")), host.log.lines.join("\n"));
    Assert.isTrue(host.log.lines.some(t => t.startsWith("Reading the issues earlier messages name stopped")), host.log.lines.join("\n"));
  }

  private static reply(chat: Chat, teammate: Teammate, id: string, askedId: string, text: string): Message {
    return new Message(id, chat.id, id === "z2" ? 101 : 102, MessageAuthor.Provider, askedId, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, text, null, "t")],
      new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false), "t", "t", "t", [],
      teammate.id, teammate.name);
  }

  private static steered(chat: Chat, id: string, text: string, replyId: string | null, sequence: number = 100): Message {
    return new Message(id, chat.id, sequence, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, text, Object.isNull(replyId) ? null : { steered: true, steeredInto: replyId }, "t")], null, "t", null, "t");
  }

  private static async namesAsync(host: CoreHost, ...teammates: readonly Teammate[]): Promise<string> {
    return (await host.context.database.connection.queryAsync(
      new SqlQuery("SELECT teammateId, repository || '#' || number AS name FROM issueNames ORDER BY namedAt, number")))
      .map(t => `${teammates.find(teammate => teammate.id === t.readString("teammateId"))?.name ?? "?"} ${t.readString("name")}`).join();
  }
}
