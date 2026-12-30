/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setImmediate } from "node:timers/promises";

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ApprovalAsk, type ITurnListener, Resources, type SessionCompaction, TurnOutcome, TurnResult, TurnWake } from "@noldova/teamrun.core";
import {
  AbilityCell, AbilitySource, ApprovalDecideParams, ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalScope, ChatCreateParams, ChatIdParams,
  ChatMemberParams, ChatMemberSettings, ChatMemberSettingsParams, ChatRewindParams, ChatSessionResetParams, ContextUsage, EventName, Harness, Message,
  MessageAuthor, MessageDetail, MessageIdParams, MessageIdsParams, MessageListParams, MessageSendParams, type MessageSendResult, MessageStatus,
  ObservedSettings, ProviderAbilities, ProviderAbility, ProviderKind, Resources as ProtocolResources, ReplyUsage, RequestedSettings, type Teammate,
  TeammateCreateParams
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";

class HeldSummaries {
  public readonly reached: PromiseWithResolvers<void> = Promise.withResolvers<void>();
  public readonly released: PromiseWithResolvers<void> = Promise.withResolvers<void>();
}

class ThresholdCase {
  public constructor(public readonly window: number, public readonly used: number, public readonly kept: string) {
  }
}

@TestClass
export class OwnCompactionsTests {
  @TestMethod
  public async compactsASessionPastItsThresholdAfterTheTurnAndTheNextTurnResumesItAfterTheDivider(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const compactions = OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    const chat = await host.createChatAsync();
    const alice = await OwnCompactionsTests.teammateAsync(host);
    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice write the release notes", alice);
    host.adapter.usage = new ReplyUsage(90_000, 500, null, new ContextUsage(90_000, 100_000, null));
    host.adapter.detailTexts = ["The notes are written."];
    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice shorten them", alice);
    host.adapter.usage = null;

    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice plan the migration", alice);

    const isolated = host.adapter.requests.filter(t => t.isolated && t.prompt.includes("shorten them"));
    const divider = (await OwnCompactionsTests.chatAsync(host, chat.id)).find(t => t.author === MessageAuthor.TeamRun);
    const payload = JSON.stringify(divider?.details[0]?.payload);
    Assert.areEqual(1, isolated.length);
    Assert.isTrue(["release notes", "shorten them"].every(t => isolated[0]?.prompt.includes(t)), isolated[0]?.prompt);
    const prefix = Resources.formatOwnCompactionSummary(String.empty);
    const resumed = String(host.adapter.requests.at(-1)?.resumeNativeSessionId);
    Assert.areEqual(`${resumed}|20000|true`, compactions.map(t => `${t.nativeSessionId}|${t.keptTokens}|${t.summary.startsWith(prefix)}`).join(","));
    Assert.areEqual(Resources.formatOwnCompaction("Alice"), divider?.details[0]?.text);
    Assert.isTrue(payload.includes(`"source":"${ProtocolResources.sessionCompactedSource}"`) && payload.includes(`"teammateId":"${alice.id}"`)
      && payload.includes("\"compaction\":true"), payload);
    Assert.isTrue(resumed.startsWith("session-"), resumed);
  }

  @TestMethod
  public async compactsPastTheWindowLessTheLargerOf15PercentAndTheLowerOf16000AndAQuarterAndKeepsAtMost20000OrAQuarter(): Promise<void> {
    const cases: readonly ThresholdCase[] = [new ThresholdCase(100_000, 83_999, ""), new ThresholdCase(100_000, 84_000, "20000"),
      new ThresholdCase(200_000, 165_000, ""), new ThresholdCase(200_000, 175_000, "20000"), new ThresholdCase(40_000, 30_000, "10000"),
      new ThresholdCase(8_192, 6_143, ""), new ThresholdCase(8_192, 6_144, "2048")];
    const seen: string[] = [];
    for (const { window, used } of cases) {
      await using host = await CoreHost.createAsync();
      const compactions = OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
      const chat = await host.createChatAsync();
      const alice = await OwnCompactionsTests.teammateAsync(host);
      host.adapter.usage = new ReplyUsage(used, 500, null, new ContextUsage(used, window, null));
      await OwnCompactionsTests.askAsync(host, chat.id, "@Alice write the release notes", alice);
      host.adapter.usage = null;

      await OwnCompactionsTests.askAsync(host, chat.id, "@Alice shorten them", alice);

      seen.push(compactions.map(t => String(t.keptTokens)).join(","));
    }
    Assert.areEqual(cases.map(t => t.kept).join("|"), seen.join("|"));
  }

  @TestMethod
  public async compactsNothingWhenNeitherTheToolNorTheTeammateGivesAWindow(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const compactions = OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    const chat = await host.createChatAsync();
    const alice = await OwnCompactionsTests.teammateAsync(host);
    host.adapter.usage = new ReplyUsage(900_000, 500, null, null);
    await OwnCompactionsTests.askAsync(host, chat.id, `@Alice read ${"x".repeat(700_000)}`, alice);
    host.adapter.usage = null;

    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice and now?", alice);

    Assert.areEqual(0, compactions.length);
  }

  @TestMethod
  public async compactsOnCompactWithTheWindowTheToolReportedWhenTheTeammateChoseNone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const compactions = OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    const chat = await host.createChatAsync();
    const alice = await OwnCompactionsTests.teammateAsync(host);
    host.adapter.usage = new ReplyUsage(1_000, 500, null, new ContextUsage(1_000, 40_000, null));
    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice write the release notes", alice);
    host.adapter.usage = null;

    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice /compact", alice);

    const listed = await OwnCompactionsTests.chatAsync(host, chat.id);
    const answer = listed.at(-1);
    const payload = JSON.stringify(answer?.details.at(-1)?.payload);
    const summary = host.adapter.requests.find(t => t.isolated && t.prompt.startsWith(Resources.formatOwnSummaryPrompt(String.empty)));
    Assert.areEqual("10000", compactions.map(t => String(t.keptTokens)).join(","));
    Assert.areEqual(`${MessageAuthor.Provider}|${Resources.formatOwnCompaction("Alice")}`, `${answer?.author}|${answer?.details.at(-1)?.text}`);
    Assert.isTrue(payload.includes(`"source":"${ProtocolResources.sessionCompactedSource}"`) && payload.includes("\"compaction\":true"), payload);
    Assert.isFalse(listed.some(t => t.author === MessageAuthor.TeamRun));
    Assert.isTrue(summary?.prompt.includes("release notes") ?? false, summary?.prompt);
    Assert.isFalse(summary?.prompt.includes("/compact") ?? true, summary?.prompt);
  }

  @TestMethod
  public async putsThePreviousSummaryInTheNextCompactionsSummaryTurn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    const chat = await host.createChatAsync();
    const alice = await OwnCompactionsTests.teammateAsync(host);
    host.adapter.usage = new ReplyUsage(90_000, 500, null, new ContextUsage(90_000, 100_000, null));
    host.adapter.detailTexts = ["The notes are written."];
    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice write the release notes", alice);
    host.adapter.usage = null;
    host.adapter.detailTexts = ["Next."];
    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice plan the migration", alice);

    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice /compact", alice);

    const asked = Resources.formatOwnSummaryPrompt(String.empty);
    const [, second] = host.adapter.requests.filter(t => t.isolated && t.prompt.startsWith(asked)).map(t => t.prompt);
    Assert.isTrue(second?.includes(Resources.formatHandoverSummary("The notes are written.")) ?? false, second);
    Assert.isTrue(second?.includes("plan the migration") ?? false, second);
    Assert.isFalse(second?.includes("write the release notes") ?? true, second);
  }

  @TestMethod
  public async stopsACompactionWhoseChatIsResetAndPostsNothingButLeavesAnotherChatsCompactionAlone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const compactions = OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    const held = OwnCompactionsTests.holdSummaries(host);
    const chat = await host.createChatAsync();
    const other = await host.createChatAsync();
    const alice = await OwnCompactionsTests.teammateAsync(host);
    host.adapter.usage = new ReplyUsage(90_000, 500, null, new ContextUsage(90_000, 100_000, null));
    await OwnCompactionsTests.sendAsync(host, chat.id, "@Alice write the release notes", alice);
    await held.reached.promise;
    host.adapter.usage = null;

    await host.chats.addMemberAsync(new ChatMemberParams(other.id, alice.id));
    await host.engine.resetSessionAsync(new ChatSessionResetParams(other.id, alice.id));
    await host.engine.resetSessionAsync(new ChatSessionResetParams(chat.id, alice.id));
    held.released.resolve();
    await host.engine.waitForIdle();

    const listed = await OwnCompactionsTests.chatAsync(host, chat.id);
    Assert.areEqual(0, compactions.length);
    Assert.isFalse(listed.some(t => t.details.some(d => JSON.stringify(d.payload).includes(ProtocolResources.sessionCompactedSource))));
  }

  @TestMethod
  public async stopsACompactionOnShutdownAndWaitsForIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const compactions = OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    const held = OwnCompactionsTests.holdSummaries(host);
    const chat = await host.createChatAsync();
    const alice = await OwnCompactionsTests.teammateAsync(host);
    host.adapter.usage = new ReplyUsage(90_000, 500, null, new ContextUsage(90_000, 100_000, null));
    await OwnCompactionsTests.sendAsync(host, chat.id, "@Alice write the release notes", alice);
    await held.reached.promise;

    await host.engine.shutdown();

    Assert.areEqual(0, compactions.length);
    Assert.isFalse((await OwnCompactionsTests.chatAsync(host, chat.id)).some(t => t.author === MessageAuthor.TeamRun));
  }

  @TestMethod
  public async namesTheAccountOfACompactReplyWhileItsSummaryIsWrittenAndAfterwards(): Promise<void> {
    await using host = await CoreHost.createAsync();
    OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    const chat = await host.createChatAsync();
    const alice = await OwnCompactionsTests.teammateAsync(host);
    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice write the release notes", alice);
    const held = OwnCompactionsTests.holdSummaries(host);
    const [reply] = (await OwnCompactionsTests.sendAsync(host, chat.id, "@Alice /compact", alice)).replies;
    Assert.isDefined(reply);
    await held.reached.promise;

    const told = host.listener.events.filter(t => t.name === EventName.MessageUpdated).map(t => Message.fromJson(t.payload)).findLast(t => t.id === reply.id);
    const running = await host.messages.findAsync(reply.id);
    held.released.resolve();
    await host.engine.waitForIdle();
    const ended = await host.messages.findAsync(reply.id);

    Assert.areEqual("Pending true,Running false,Running false,Completed false",
      [reply, told, running, ended].map(t => `${t?.status} ${t?.provenance?.awaitsAccount}`).join());
  }

  @TestMethod
  public async endsACompactReplyThePersonStopsWhileItsSummaryIsWrittenAsStopped(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const compactions = OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    const chat = await host.createChatAsync();
    const alice = await OwnCompactionsTests.teammateAsync(host);
    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice write the release notes", alice);
    const held = OwnCompactionsTests.holdSummaries(host);
    const [reply] = (await OwnCompactionsTests.sendAsync(host, chat.id, "@Alice /compact", alice)).replies;
    Assert.isDefined(reply);
    await held.reached.promise;

    await host.engine.cancelAsync(new MessageIdParams(reply.id));
    held.released.resolve();
    await host.engine.waitForIdle();

    const stopped = await host.messages.findAsync(reply.id);
    Assert.areEqual(MessageStatus.Cancelled, stopped?.status);
    Assert.areEqual(0, compactions.length);
    Assert.isFalse(stopped?.details.some(t => t.text.startsWith("TeamRun")) ?? true, stopped?.details.map(t => t.text).join("\n"));
  }

  @TestMethod
  public async saysThatACompactReplyWaitsForTheSavedSecretOfItsSummaryAndEndsItAtAStop(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const compactions = OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    const chat = await host.createChatAsync();
    const alice = await OwnCompactionsTests.teammateAsync(host);
    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice write the release notes", alice);
    const reached = Promise.withResolvers<void>();
    host.adapter.askIsolated = async (_request, listener): Promise<TurnResult> => {
      const held = new Promise<TurnResult>(() => undefined);
      const read = listener.secretWait?.awaitAsync(held) ?? held;
      reached.resolve();
      return read;
    };
    const [reply] = (await OwnCompactionsTests.sendAsync(host, chat.id, "@Alice /compact", alice)).replies;
    Assert.isDefined(reply);
    await reached.promise;

    host.timer.advance(Resources.secretWaitDelay);
    await host.until("the note", async () => (await host.messages.findAsync(reply.id))?.details
      .some(t => t.text === Resources.secretWaitingOn(process.platform)) ?? false);
    await host.engine.cancelAsync(new MessageIdParams(reply.id));
    await host.engine.waitForIdle();

    Assert.areEqual(`${MessageStatus.Cancelled}|0`, `${(await host.messages.findAsync(reply.id))?.status}|${compactions.length}`);
  }

  @TestMethod
  public async showsACompactReplyAsRunningWhileItsSummaryIsWrittenSoTheChatsStopEndsIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const compactions = OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    const chat = await host.createChatAsync();
    const alice = await OwnCompactionsTests.teammateAsync(host);
    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice write the release notes", alice);
    const held = OwnCompactionsTests.holdSummaries(host);
    const [reply] = (await OwnCompactionsTests.sendAsync(host, chat.id, "@Alice /compact", alice)).replies;
    Assert.isDefined(reply);
    await held.reached.promise;
    const during = await host.messages.findAsync(reply.id);

    const stopping = host.engine.stopRunningAsync(new MessageIdsParams([reply.id]));
    held.released.resolve();
    const stopped = await stopping;
    await host.engine.waitForIdle();

    Assert.areEqual(MessageStatus.Running, during?.status);
    Assert.areEqual(`${reply.id}:${MessageStatus.Cancelled}`, stopped.map(t => `${t.id}:${t.status}`).join(","));
    Assert.areEqual(0, compactions.length);
  }

  @TestMethod
  public async keepsThePersonsOwnEditsAtARewindPastACompactReplyStoppedWhileItsSummaryWasWritten(): Promise<void> {
    await using host = await CoreHost.createAsync();
    OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const folder = chat.folder;
    Assert.isNotNull(folder);
    const alice = await OwnCompactionsTests.teammateAsync(host);
    host.adapter.writeFiles = { "notes.md": "first\n" };
    const first = await OwnCompactionsTests.sendAsync(host, chat.id, "@Alice write the release notes", alice);
    await host.engine.waitForIdle();
    const held = OwnCompactionsTests.holdSummaries(host);
    const [reply] = (await OwnCompactionsTests.sendAsync(host, chat.id, "@Alice /compact", alice)).replies;
    Assert.isDefined(reply);
    await held.reached.promise;
    await host.engine.stopRunningAsync(new MessageIdsParams([reply.id]));
    held.released.resolve();
    await host.engine.waitForIdle();
    writeFileSync(join(folder, "own.md"), "mine\n");

    const scope = await host.engine.rewindScopeAsync(new ChatRewindParams(chat.id, first.sent.id, true));
    await host.engine.rewindAsync(new ChatRewindParams(chat.id, first.sent.id, true));

    Assert.isNull(scope.wholeFolderReason);
    Assert.areEqual("false mine\n", `${existsSync(join(folder, "notes.md"))} ${readFileSync(join(folder, "own.md"), "utf8")}`);
  }

  @TestMethod
  public async compactsASessionPastItsThresholdAfterATurnItsToolStartedItself(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const compactions = OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    const chat = await host.createChatAsync();
    const provider = await host.providerOfAsync();
    const params = new TeammateCreateParams("Alice", null, provider.id, Harness.Provider, "fake-small", null, null, null, 200_000);
    const alice = await host.teammates.createAsync(params);
    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice run it in the background", alice);
    const listener = host.adapter.lastListener;
    Assert.isNotNull(listener);
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, `read ${"x".repeat(700_000)}`, null, null),
      new RequestedSettings(host.adapter.descriptor.id, null, null), provider.id));
    await host.engine.waitForIdle();
    const before = compactions.length;

    const wake = await listener.onWakeAsync(new TurnWake(null, null));
    Assert.isNotNull(wake);
    wake.end(new TurnResult(TurnOutcome.Completed, "native-1", new ObservedSettings("fake", "fake-small", null, null), null));
    await host.engine.waitForIdle();

    Assert.areEqual("0,1", [before, compactions.length].join(","));
  }

  @TestMethod
  public async keepsAMessagePostedWhileTheSummaryIsWrittenOutOfWhatTheSummaryCovers(): Promise<void> {
    await using host = await CoreHost.createAsync();
    OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    const held = OwnCompactionsTests.holdSummaries(host);
    const chat = await host.createChatAsync();
    const alice = await OwnCompactionsTests.teammateAsync(host);
    const bob = await OwnCompactionsTests.teammateAsync(host, "Bob");
    host.adapter.usage = new ReplyUsage(90_000, 500, null, new ContextUsage(90_000, 100_000, null));
    const closed = OwnCompactionsTests.turnClosed(host);
    await OwnCompactionsTests.sendAsync(host, chat.id, "@Alice write the release notes", alice);
    await Promise.all([closed, held.reached.promise]);
    host.adapter.usage = null;
    await OwnCompactionsTests.sendAsync(host, chat.id, "@Bob the deadline moved to Friday", bob);
    held.released.resolve();
    await host.engine.waitForIdle();
    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice and now?", alice);
    const kept = await host.context.database.connection.queryAsync(new SqlQuery("SELECT through FROM handoverSummaries", []));

    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice /compact", alice);

    const asked = Resources.formatOwnSummaryPrompt(String.empty);
    const summaries = host.adapter.requests.filter(t => t.isolated && t.prompt.startsWith(asked)).map(t => t.prompt);
    const [first] = (await OwnCompactionsTests.chatAsync(host, chat.id)).filter(t => t.teammateId === alice.id && t.author !== MessageAuthor.User);
    Assert.areEqual(2, summaries.length);
    Assert.isFalse(summaries[0]?.includes("deadline moved") ?? true, summaries[0]);
    Assert.isTrue(summaries[1]?.includes("deadline moved") ?? false, summaries[1]);
    Assert.areEqual(String(first?.sequence), String(kept[0]?.readInteger("through")));
  }

  @TestMethod
  public async tellsTheSessionAfterACompactNothingItsSummaryHolds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    const chat = await host.createChatAsync();
    const alice = await OwnCompactionsTests.teammateAsync(host);
    const bob = await OwnCompactionsTests.teammateAsync(host, "Bob");
    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice write the release notes", alice);
    await OwnCompactionsTests.askAsync(host, chat.id, "@Bob the deadline moved to Friday", bob);
    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice /compact", alice);

    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice and now?", alice);

    const next = Listed.at(host.adapter.requests, -1);
    Assert.isTrue(String(next.resumeNativeSessionId).startsWith("session-"));
    Assert.areEqual("false,true", ["deadline moved", "and now?"].map(t => String(next.prompt.includes(t))).join(), next.prompt);
    Assert.isFalse(next.prompt.includes(Resources.formatParticipantLabel("Bob")), next.prompt);
  }

  @TestMethod
  public async tellsTheSessionOfARewindNothingTheSummaryOfALaterCompactHolds(): Promise<void> {
    await using host = await CoreHost.createAsync(true);
    const compactions = OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    const chat = await host.createChatAsync();
    const alice = await OwnCompactionsTests.teammateAsync(host);
    const bob = await OwnCompactionsTests.teammateAsync(host, "Bob");
    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice write the release notes", alice);
    await OwnCompactionsTests.askAsync(host, chat.id, "@Bob the deadline moved to Friday", bob);
    const { sent } = await OwnCompactionsTests.sendAsync(host, chat.id, "@Alice shorten them", alice);
    await host.engine.waitForIdle();
    await host.engine.rewindAsync(new ChatRewindParams(chat.id, sent.id, false));
    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice /compact", alice);

    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice and now?", alice);

    const next = Listed.at(host.adapter.requests, -1);
    Assert.areEqual("fork-1 fork-1", `${compactions.map(t => t.nativeSessionId).join()} ${next.resumeNativeSessionId}`);
    Assert.isTrue(next.prompt.includes("and now?"), next.prompt);
    Assert.isFalse(next.prompt.includes(Resources.formatParticipantLabel("Bob")), next.prompt);
  }

  @TestMethod
  public async tellsTheSessionAfterACompactionOfItsOwnWhatWasSaidWhileItsSummaryWasWritten(): Promise<void> {
    await using host = await CoreHost.createAsync();
    OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    const held = OwnCompactionsTests.holdSummaries(host);
    const chat = await host.createChatAsync();
    const alice = await OwnCompactionsTests.teammateAsync(host);
    const bob = await OwnCompactionsTests.teammateAsync(host, "Bob");
    host.adapter.usage = new ReplyUsage(90_000, 500, null, new ContextUsage(90_000, 100_000, null));
    const closed = OwnCompactionsTests.turnClosed(host);
    await OwnCompactionsTests.sendAsync(host, chat.id, "@Alice write the release notes", alice);
    await Promise.all([closed, held.reached.promise]);
    host.adapter.usage = null;
    const sent = await OwnCompactionsTests.sendAsync(host, chat.id, "@Bob the office is closed on Monday", bob);
    const said = Listed.at(sent.replies, 0);
    await host.until("Bob's reply ends", async () => (await host.messages.findAsync(said.id))?.status === MessageStatus.Completed);
    held.released.resolve();
    await host.engine.waitForIdle();

    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice and now?", alice);
    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice and then?", alice);

    const [next, last] = [Listed.at(host.adapter.requests, -2), Listed.at(host.adapter.requests, -1)];
    const [told, toldLast] = [next, last].map(t => ["release notes", "closed on Monday", "and now?", "and then?"].filter(u => t.prompt.includes(u)).join());
    Assert.isTrue(String(next.resumeNativeSessionId).startsWith("session-"));
    Assert.areEqual("closed on Monday,and now?", told, next.prompt);
    Assert.areEqual("and then?", toldLast, last.prompt);
  }

  @TestMethod
  public async tellsTheSessionAfterACompactionOfItsOwnNothingThatEndedWhileTheReplyBeforeItRan(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const compactions = OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    const chat = await host.createChatAsync();
    const alice = await OwnCompactionsTests.teammateAsync(host);
    const bob = await OwnCompactionsTests.teammateAsync(host, "Bob");
    const [started, ended] = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
    host.adapter.approvalAsk = new ApprovalAsk("req-1", ApprovalKind.Command, "commandExecution", "Run the build", { command: "npm run build" },
      [new ApprovalOption("accept", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once)]);
    host.adapter.steps = [(): void => {
      if (String(Listed.at(host.adapter.requests, -1).instructions).startsWith("Alice's role"))
        host.adapter.approvalAsk = null;
    }];
    host.adapter.holdTurn = async (request): Promise<void> => {
      if (!String(request.instructions).startsWith("Alice's role"))
        return;
      started.resolve();
      await ended.promise;
    };
    host.adapter.usage = new ReplyUsage(90_000, 500, null, new ContextUsage(90_000, 100_000, null));
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob @Alice check the build", null, null, [], [bob.id, alice.id]));
    await started.promise;
    const asked = Listed.at(await host.approvals.listAsync(new ChatIdParams(chat.id)), 0);
    await host.engine.decideAsync(new ApprovalDecideParams(asked.id, "accept"));
    const bobReply = Listed.at(sent.replies.filter(t => t.teammateId === bob.id), 0);
    await host.until("Bob's reply ends", async () => (await host.messages.findAsync(bobReply.id))?.status === MessageStatus.Completed);
    ended.resolve();
    await host.engine.waitForIdle();
    host.adapter.holdTurn = null;
    host.adapter.usage = null;

    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice plan the migration", alice);

    const next = Listed.at(host.adapter.requests, -1);
    Assert.isTrue(compactions.some(t => t.nativeSessionId === next.resumeNativeSessionId));
    Assert.isTrue(next.prompt.includes("plan the migration"), next.prompt);
    Assert.isFalse(next.prompt.includes(Resources.formatParticipantLabel("Bob")), next.prompt);
  }

  @TestMethod
  public async tellsTheSessionKeptOnAnotherProviderWhatOnlyTheCompactedOneKnows(): Promise<void> {
    await using host = await CoreHost.createAsync();
    OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    const spare = await host.createProviderAsync("fake", "Spare");
    const chat = await host.createChatAsync();
    const alice = await OwnCompactionsTests.teammateAsync(host);
    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice write the release notes", alice);
    const first = Listed.at(await OwnCompactionsTests.sessionsAsync(host, chat.id), -1);
    await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, alice.id, new ChatMemberSettings(null, null, null, spare.id)));
    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice shorten them", alice);
    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice /compact", alice);
    await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, alice.id, null));

    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice plan the migration", alice);

    const next = Listed.at(host.adapter.requests, -1);
    Assert.areEqual(first, next.resumeNativeSessionId);
    Assert.areEqual("false,true,true", ["release notes", "shorten them", "plan the migration"].map(t => String(next.prompt.includes(t))).join(), next.prompt);
  }

  @TestMethod
  public async endsAStoppedReplyThatWaitsForTheCompactionAtOnceAndKeepsTrackOfTheCompactionStillRunning(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const compactions = OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    const held = OwnCompactionsTests.holdSummaries(host);
    const chat = await host.createChatAsync();
    const alice = await OwnCompactionsTests.teammateAsync(host);
    host.adapter.usage = new ReplyUsage(90_000, 500, null, new ContextUsage(90_000, 100_000, null));
    const closed = OwnCompactionsTests.turnClosed(host);
    await OwnCompactionsTests.sendAsync(host, chat.id, "@Alice write the release notes", alice);
    await Promise.all([closed, held.reached.promise]);
    host.adapter.usage = null;
    const sent = await OwnCompactionsTests.sendAsync(host, chat.id, "@Alice and next?", alice);
    const [reply] = sent.replies;
    Assert.isDefined(reply);
    while (OwnCompactionsTests.dueAt(host, Resources.ownCompactionWaitLimit) === 0)
      await host.timer.delayed;
    const ended = OwnCompactionsTests.turnClosed(host);

    await host.engine.cancelAsync(new MessageIdParams(reply.id));
    await ended;
    const stopped = await host.messages.findAsync(reply.id);
    await host.engine.resetSessionAsync(new ChatSessionResetParams(chat.id, alice.id));
    held.released.resolve();
    await host.engine.waitForIdle();

    Assert.areEqual(MessageStatus.Cancelled, stopped?.status);
    Assert.isFalse(host.adapter.requests.some(t => !t.isolated && t.prompt.includes("and next?")));
    Assert.areEqual(0, compactions.length);
    Assert.isFalse(await OwnCompactionsTests.hasCompactionNoteAsync(host, chat.id));
  }

  @TestMethod
  public async showsAReplyThatWaitsForTheCompactionAsRunningSoTheChatsStopEndsItAtOnce(): Promise<void> {
    await using host = await CoreHost.createAsync();
    OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    const held = OwnCompactionsTests.holdSummaries(host);
    const chat = await host.createChatAsync();
    const alice = await OwnCompactionsTests.teammateAsync(host);
    host.adapter.usage = new ReplyUsage(90_000, 500, null, new ContextUsage(90_000, 100_000, null));
    const closed = OwnCompactionsTests.turnClosed(host);
    await OwnCompactionsTests.sendAsync(host, chat.id, "@Alice write the release notes", alice);
    await Promise.all([closed, held.reached.promise]);
    host.adapter.usage = null;
    const [reply] = (await OwnCompactionsTests.sendAsync(host, chat.id, "@Alice and next?", alice)).replies;
    Assert.isDefined(reply);
    while (OwnCompactionsTests.dueAt(host, Resources.ownCompactionWaitLimit) === 0)
      await host.timer.delayed;
    const during = await host.messages.findAsync(reply.id);

    const stopped = await host.engine.stopRunningAsync(new MessageIdsParams([reply.id]));
    held.released.resolve();
    await host.engine.waitForIdle();

    Assert.areEqual(MessageStatus.Running, during?.status);
    Assert.areEqual(`${reply.id}:${MessageStatus.Cancelled}`, stopped.map(t => `${t.id}:${t.status}`).join(","));
    Assert.isFalse(host.adapter.requests.some(t => !t.isolated && t.prompt.includes("and next?")));
  }

  @TestMethod
  public async runsTheNextTurnOnceItHasWaitedTheLimitForACompactionStillRunning(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const compactions = OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    const compacting = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    host.adapter.compactSessionAsync = async (compaction: SessionCompaction): Promise<void> => {
      compacting.resolve();
      await release.promise;
      compactions.push(compaction);
    };
    const chat = await host.createChatAsync();
    const alice = await OwnCompactionsTests.teammateAsync(host);
    host.adapter.usage = new ReplyUsage(90_000, 500, null, new ContextUsage(90_000, 100_000, null));
    const closed = OwnCompactionsTests.turnClosed(host);
    await OwnCompactionsTests.sendAsync(host, chat.id, "@Alice write the release notes", alice);
    await Promise.all([closed, compacting.promise]);
    host.adapter.usage = null;
    const asked = host.adapter.requests.length;
    await OwnCompactionsTests.sendAsync(host, chat.id, "@Alice and next?", alice);
    while (OwnCompactionsTests.dueAt(host, Resources.ownCompactionWaitLimit) === 0)
      await host.timer.delayed;

    host.timer.advance(Resources.ownCompactionWaitLimit);
    await host.adapter.requested(asked + 1);
    const during = compactions.length;
    release.resolve();
    await host.engine.waitForIdle();

    Assert.isTrue(host.adapter.requests[asked]?.prompt.includes("and next?") ?? false, host.adapter.requests[asked]?.prompt);
    Assert.areEqual("0,1", [during, compactions.length].join(","));
  }

  @TestMethod
  @TestData(false, 1)
  @TestData(true, 0)
  public async givesASlowModelsSummaryTheTimeItNeedsUntilANextMessageHasWaitedForIt(isSlow: boolean, limits: number): Promise<void> {
    await using host = await CoreHost.createAsync();
    const compactions = OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    host.adapter.hasSlowSummaries = isSlow;
    const held = OwnCompactionsTests.holdSummaries(host);
    const chat = await host.createChatAsync();
    const alice = await OwnCompactionsTests.teammateAsync(host);
    host.adapter.usage = new ReplyUsage(90_000, 500, null, new ContextUsage(90_000, 100_000, null));
    const closed = OwnCompactionsTests.turnClosed(host);
    await OwnCompactionsTests.sendAsync(host, chat.id, "@Alice write the release notes", alice);
    await Promise.all([closed, held.reached.promise]);
    host.adapter.usage = null;
    const due = OwnCompactionsTests.dueAt(host, Resources.ownSummaryTimeout);
    await OwnCompactionsTests.sendAsync(host, chat.id, "@Alice and next?", alice);
    while (OwnCompactionsTests.dueAt(host, Resources.ownCompactionWaitLimit) === 0)
      await host.timer.delayed;

    host.timer.advance(Resources.ownCompactionWaitLimit);
    await host.engine.waitForIdle();

    const texts = (await OwnCompactionsTests.chatAsync(host, chat.id)).flatMap(t => t.details.map(d => d.text));
    Assert.areEqual(limits, due);
    Assert.areEqual(0, compactions.length);
    Assert.isTrue(texts.some(t => t.startsWith("TeamRun couldn't compact Alice's session")), JSON.stringify(texts));
    Assert.isTrue(host.adapter.requests.some(t => !t.isolated && t.prompt.includes("and next?")));
  }

  @TestMethod
  public async stopsACompactionWhoseChatIsRewoundOrDeletedAndPostsNothing(): Promise<void> {
    for (const deletes of [false, true]) {
      await using host = await CoreHost.createAsync();
      const compactions = OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
      const held = OwnCompactionsTests.holdSummaries(host);
      const chat = await host.createChatAsync();
      const alice = await OwnCompactionsTests.teammateAsync(host);
      await OwnCompactionsTests.askAsync(host, chat.id, "@Alice read the plan", alice);
      host.adapter.usage = new ReplyUsage(90_000, 500, null, new ContextUsage(90_000, 100_000, null));
      const closed = OwnCompactionsTests.turnClosed(host);
      const { sent } = await OwnCompactionsTests.sendAsync(host, chat.id, "@Alice write the release notes", alice);
      await Promise.all([closed, held.reached.promise]);
      host.adapter.usage = null;

      if (deletes) {
        await host.chats.deleteAsync(new ChatIdParams(chat.id));
        await host.engine.forgetAsync([chat.id]);
      }
      else
        await host.engine.rewindAsync(new ChatRewindParams(chat.id, sent.id, false));
      held.released.resolve();
      await host.engine.waitForIdle();

      Assert.areEqual(0, compactions.length, String(deletes));
      if (!deletes)
        Assert.isFalse(await OwnCompactionsTests.hasCompactionNoteAsync(host, chat.id));
    }
  }

  @TestMethod
  public async writesTheNoteBeforeTheDividerOfAResetThatComesWhileTheNoteIsWritten(): Promise<void> {
    await using host = await CoreHost.createAsync();
    OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    const chat = await host.createChatAsync();
    const alice = await OwnCompactionsTests.teammateAsync(host);
    const writing = Promise.withResolvers<void>();
    const write = Promise.withResolvers<void>();
    const insert = host.messages.insertAsync.bind(host.messages);
    host.messages.insertAsync = async (message: Message, transaction?: SqlTransaction): Promise<void> => {
      if (message.details.some(t => JSON.stringify(t.payload).includes(ProtocolResources.sessionCompactedSource))) {
        writing.resolve();
        await write.promise;
      }
      await insert(message, transaction);
    };
    host.adapter.usage = new ReplyUsage(90_000, 500, null, new ContextUsage(90_000, 100_000, null));
    await OwnCompactionsTests.sendAsync(host, chat.id, "@Alice write the release notes", alice);
    await writing.promise;
    host.adapter.usage = null;

    const reset = host.engine.resetSessionAsync(new ChatSessionResetParams(chat.id, alice.id));
    write.resolve();
    const divider = await reset;
    await host.engine.waitForIdle();

    const notes = (await OwnCompactionsTests.chatAsync(host, chat.id)).filter(t => t.details.some(d => JSON.stringify(d.payload)
      .includes(ProtocolResources.sessionCompactedSource)));
    Assert.areEqual(1, notes.length);
    Assert.isTrue((notes[0]?.sequence ?? Number.MAX_SAFE_INTEGER) < divider.sequence, `${notes[0]?.sequence} ${divider.sequence}`);
  }

  @TestMethod
  public async logsAFailedWriteOfTheDividerWithoutSayingTheSessionWasKept(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const compactions = OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    const chat = await host.createChatAsync();
    const alice = await OwnCompactionsTests.teammateAsync(host);
    const full = new RangeError("The disk is full.");
    const insert = host.messages.insertAsync.bind(host.messages);
    host.messages.insertAsync = async (message: Message, transaction?: SqlTransaction): Promise<void> => {
      if (message.details.some(t => JSON.stringify(t.payload).includes(ProtocolResources.sessionCompactedSource)))
        throw full;
      await insert(message, transaction);
    };
    host.adapter.usage = new ReplyUsage(90_000, 500, null, new ContextUsage(90_000, 100_000, null));
    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice write the release notes", alice);
    host.adapter.usage = null;

    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice and now?", alice);

    const texts = (await OwnCompactionsTests.chatAsync(host, chat.id)).flatMap(t => t.details.map(d => d.text));
    Assert.areEqual(1, compactions.length);
    Assert.isFalse(texts.some(t => t.startsWith("TeamRun couldn't compact")));
    Assert.isTrue(host.log.lines.includes(Resources.formatOwnCompactionUnposted(chat.id, Resources.formatFailureKind(full))), host.log.lines.join("\n"));
  }

  @TestMethod
  public async estimatesTheUsedTokensFromTheTranscriptWhenTheToolGivesNoneAgainstTheChosenWindow(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const compactions = OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    const chat = await host.createChatAsync();
    const provider = await host.providerOfAsync();
    const params = new TeammateCreateParams("Alice", null, provider.id, Harness.Provider, "fake-small", null, null, null, 200_000);
    const alice = await host.teammates.createAsync(params);
    await OwnCompactionsTests.askAsync(host, chat.id, `@Alice read ${"x".repeat(400_000)}`, alice);
    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice and now?", alice);
    const small = compactions.length;

    await OwnCompactionsTests.askAsync(host, chat.id, `@Alice read ${"x".repeat(700_000)}`, alice);
    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice and now?", alice);

    Assert.areEqual("0,1", [small, compactions.length].join(","));
    Assert.areEqual("200000", host.adapter.requests.filter(t => t.isolated && t.prompt.startsWith(Resources.formatOwnSummaryPrompt(String.empty)))
      .map(t => String(t.requested.contextWindow)).join(","));
  }

  @TestMethod
  public async leavesASessionWhoseToolCompactsOnItsOwnOrIsUnchecked(): Promise<void> {
    for (const cell of [AbilityCell.works(AbilitySource.Acp), AbilityCell.notChecked("not seen yet")]) {
      await using host = await CoreHost.createAsync();
      const compactions = OwnCompactionsTests.compactingKind(host, cell);
      const chat = await host.createChatAsync();
      const alice = await OwnCompactionsTests.teammateAsync(host);
      host.adapter.usage = new ReplyUsage(95_000, 500, null, new ContextUsage(95_000, 100_000, null));
      await OwnCompactionsTests.askAsync(host, chat.id, "@Alice write the release notes", alice);
      host.adapter.usage = null;

      await OwnCompactionsTests.askAsync(host, chat.id, "@Alice shorten them", alice);

      Assert.areEqual(0, compactions.length);
    }
  }

  @TestMethod
  public async leavesASessionWhoseToolIsRemovedDuringTheTurn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const compactions = OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    const chat = await host.createChatAsync();
    const alice = await OwnCompactionsTests.teammateAsync(host);
    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice write the release notes", alice);
    host.adapter.usage = new ReplyUsage(95_000, 500, null, new ContextUsage(95_000, 100_000, null));
    host.adapter.steps = [(): void => {
      host.registry.unregister(host.adapter.descriptor.id);
    }];

    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice shorten them", alice);

    Assert.areEqual(0, compactions.length);
    Assert.isFalse(await OwnCompactionsTests.hasCompactionNoteAsync(host, chat.id));
    Assert.isFalse(host.registry.has(host.adapter.descriptor.id));
  }

  @TestMethod
  public async waitsForACompactionStillRunningBeforeTheEngineIsIdle(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const compactions = OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    const held = OwnCompactionsTests.holdSummaries(host);
    const chat = await host.createChatAsync();
    const alice = await OwnCompactionsTests.teammateAsync(host);
    host.adapter.usage = new ReplyUsage(90_000, 500, null, new ContextUsage(90_000, 100_000, null));
    const closed = OwnCompactionsTests.turnClosed(host);
    await OwnCompactionsTests.sendAsync(host, chat.id, "@Alice write the release notes", alice);
    await Promise.all([closed, held.reached.promise]);
    host.adapter.usage = null;
    let idle = false;
    const waited = host.engine.waitForIdle().then(() => {
      idle = true;
    });
    await setImmediate();
    const before = idle;

    held.released.resolve();
    await waited;

    Assert.areEqual("false,1", [before, compactions.length].join(","));
    Assert.isTrue(await OwnCompactionsTests.hasCompactionNoteAsync(host, chat.id));
  }

  @TestMethod
  public async compactsAtOnceOnCompactAndSaysSoWhenTheSummaryTurnGivesNothing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const compactions = OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    const chat = await host.createChatAsync();
    const alice = await OwnCompactionsTests.teammateAsync(host);
    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice write the release notes", alice);

    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice /compact", alice);
    host.adapter.askIsolated = (): Promise<null> => Promise.resolve(null);
    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice /compact", alice);

    const texts = (await OwnCompactionsTests.chatAsync(host, chat.id)).flatMap(t => t.details.map(d => d.text));
    Assert.areEqual(1, compactions.length);
    Assert.areEqual("false", host.adapter.requests.filter(t => !t.isolated).map(t => t.compacts).join(","));
    Assert.isTrue(texts.includes(Resources.formatOwnCompaction("Alice")));
    Assert.isTrue(texts.includes(Resources.formatOwnCompactionFailed("Alice", Resources.ownCompactionUnanswered)));
  }

  private static compactingKind(host: CoreHost, autoCompact: AbilityCell): SessionCompaction[] {
    const compactions: SessionCompaction[] = [];
    const descriptor = host.adapter.descriptor;
    const abilities = descriptor.abilities;
    if (Object.isNull(abilities))
      throw new Error("The fake provider has no ability row.");
    host.adapter.descriptor = new ProviderKind(descriptor.id, descriptor.displayName, true, false, null, null, false, null, false, null, false, null,
      new ProviderAbilities({ ...abilities.cells, [ProviderAbility.AutoCompact]: autoCompact }));
    host.adapter.runsIsolated();
    host.adapter.compactSessionAsync = (compaction: SessionCompaction): Promise<void> => {
      compactions.push(compaction);
      return Promise.resolve();
    };
    return compactions;
  }

  @TestMethod
  public async leavesASessionWhoseTurnPastTheThresholdFailed(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const compactions = OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    const chat = await host.createChatAsync();
    const alice = await OwnCompactionsTests.teammateAsync(host);
    host.adapter.usage = new ReplyUsage(90_000, 500, null, new ContextUsage(90_000, 100_000, null));
    host.adapter.steps = [(): void => {
      throw new TypeError("The turn broke.");
    }];
    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice write the release notes", alice);
    host.adapter.steps = [];
    host.adapter.usage = null;

    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice shorten them", alice);

    Assert.areEqual(0, compactions.length);
  }

  @TestMethod
  public async saysSoAndKeepsTheSessionWhenItsWindowLeavesNoRoomForTheSummaryTurn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const compactions = OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    const chat = await host.createChatAsync();
    const alice = await OwnCompactionsTests.teammateAsync(host);
    host.adapter.usage = new ReplyUsage(80, 10, null, new ContextUsage(80, 100, null));
    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice write the release notes", alice);
    host.adapter.usage = null;

    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice shorten them", alice);

    const texts = (await OwnCompactionsTests.chatAsync(host, chat.id)).flatMap(t => t.details.map(d => d.text));
    Assert.areEqual(0, compactions.length);
    Assert.isTrue(texts.includes(Resources.formatOwnCompactionFailed("Alice", Resources.ownCompactionNoRoom)), texts.join("\n"));
  }

  @TestMethod
  public async saysSoWhenTheSummaryTurnFailsAndKeepsTheSession(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const compactions = OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    const chat = await host.createChatAsync();
    const alice = await OwnCompactionsTests.teammateAsync(host);
    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice write the release notes", alice);
    const broke = new TypeError("The summary turn broke.");
    host.adapter.askIsolated = (): Promise<null> => Promise.reject(broke);

    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice /compact", alice);
    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice shorten them", alice);

    const texts = (await OwnCompactionsTests.chatAsync(host, chat.id)).flatMap(t => t.details.map(d => d.text));
    Assert.isTrue(texts.includes(Resources.formatOwnCompactionFailed("Alice", Resources.formatFailureKind(broke))), texts.join("\n"));
    Assert.areEqual(0, compactions.length);
    Assert.isTrue(String(Listed.at(host.adapter.requests, -1).resumeNativeSessionId).startsWith("session-"));
  }

  @TestMethod
  public async replacesTheSessionOfAToolThatCannotRewriteItAndTheNextTurnStartsANewSessionFromTheSummary(): Promise<void> {
    await using host = await CoreHost.createAsync();
    OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    delete host.adapter.compactSessionAsync;
    const chat = await host.createChatAsync();
    const alice = await OwnCompactionsTests.teammateAsync(host);
    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice write the release notes", alice);
    host.adapter.usage = new ReplyUsage(90_000, 500, null, new ContextUsage(90_000, 100_000, null));
    host.adapter.detailTexts = ["The notes are written."];
    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice shorten them", alice);
    host.adapter.usage = null;
    host.adapter.detailTexts = ["The migration is planned."];

    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice plan the migration", alice);

    const listed = await OwnCompactionsTests.chatAsync(host, chat.id);
    const divider = listed.find(t => t.author === MessageAuthor.TeamRun);
    Assert.isDefined(divider);
    const next = Listed.at(host.adapter.requests, -1);
    const member = await host.chats.findMemberAsync(new ChatMemberParams(chat.id, alice.id));
    Assert.isNotNull(member);
    const provenance = Listed.at(listed, -1).provenance;
    Assert.isNotNull(provenance);
    Assert.areEqual(Resources.formatOwnCompactionReplaced("Alice"), Listed.at(divider.details, 0).text);
    Assert.isTrue(JSON.stringify(Listed.at(divider.details, 0).payload).includes("\"newSession\":true"));
    Assert.isNull(next.resumeNativeSessionId);
    Assert.isTrue(next.prompt.includes(Resources.formatOwnCompactionSummary("The notes are written.")), next.prompt);
    Assert.isFalse(next.prompt.includes("write the release notes"), next.prompt);
    Assert.isTrue(next.prompt.includes("plan the migration"), next.prompt);
    Assert.areEqual(provenance.nativeSessionId, member.nativeSessionId);
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async tellsTheNextTurnAnotherTeammatesEarlierReplyThatEndedAfterTheSummaryWasAsked(replaces: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    if (replaces)
      delete host.adapter.compactSessionAsync;
    const held = OwnCompactionsTests.holdSummaries(host);
    const chat = await host.createChatAsync();
    const alice = await OwnCompactionsTests.teammateAsync(host);
    const bob = await OwnCompactionsTests.teammateAsync(host, "Bob");
    host.adapter.approvalAsk = new ApprovalAsk("req-1", ApprovalKind.Command, "commandExecution", "Run the build", { command: "npm run build" },
      [new ApprovalOption("accept", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once)]);
    host.adapter.steps = [(): void => {
      if (String(Listed.at(host.adapter.requests, -1).instructions).startsWith("Alice's role"))
        host.adapter.approvalAsk = null;
    }];
    host.adapter.usage = new ReplyUsage(90_000, 500, null, new ContextUsage(90_000, 100_000, null));
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob @Alice check the build", null, null, [], [bob.id, alice.id]));
    await held.reached.promise;
    host.adapter.usage = null;
    const askedBy = new Date().toISOString();
    while (new Date().toISOString() <= askedBy)
      await setImmediate();
    const asked = Listed.at(await host.approvals.listAsync(new ChatIdParams(chat.id)), 0);
    await host.engine.decideAsync(new ApprovalDecideParams(asked.id, "accept"));
    const bobReply = Listed.at(sent.replies.filter(t => t.teammateId === bob.id), 0);
    const aliceReply = Listed.at(sent.replies.filter(t => t.teammateId === alice.id), 0);
    await host.until("Bob's reply ends", async () => (await host.messages.findAsync(bobReply.id))?.status === MessageStatus.Completed);
    held.released.resolve();
    await host.engine.waitForIdle();

    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice plan the migration", alice);

    const next = Listed.at(host.adapter.requests.filter(t => String(t.instructions).startsWith("Alice's role")), -1);
    Assert.isTrue(bobReply.sequence < aliceReply.sequence);
    Assert.areEqual(replaces, Object.isNull(next.resumeNativeSessionId));
    Assert.areEqual(replaces, next.prompt.includes(Resources.formatOwnCompactionSummary("Working")), next.prompt);
    Assert.isTrue(next.prompt.includes(`${Resources.formatParticipantLabel("Bob")}Working`), next.prompt);
    Assert.isFalse(next.prompt.includes(`${Resources.formatParticipantLabel("Alice")}Working`), next.prompt);
  }

  @TestMethod
  public async startsTheNewSessionFromTheSummaryOfANoteThatDoesNotSayWhenItsSummaryWasAsked(): Promise<void> {
    await using host = await CoreHost.createAsync();
    OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    delete host.adapter.compactSessionAsync;
    const chat = await host.createChatAsync();
    const alice = await OwnCompactionsTests.teammateAsync(host);
    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice write the release notes", alice);
    host.adapter.usage = new ReplyUsage(90_000, 500, null, new ContextUsage(90_000, 100_000, null));
    host.adapter.detailTexts = ["The notes are written."];
    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice shorten them", alice);
    host.adapter.usage = null;
    const divider = (await OwnCompactionsTests.chatAsync(host, chat.id)).find(t => t.author === MessageAuthor.TeamRun);
    Assert.isDefined(divider);
    await host.messages.updateAsync(divider.withDetails(divider.details.map(t => OwnCompactionsTests.withoutAskedAt(t))));
    host.adapter.detailTexts = ["The migration is planned."];

    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice plan the migration", alice);

    const next = Listed.at(host.adapter.requests, -1);
    Assert.isNull(next.resumeNativeSessionId);
    Assert.isTrue(next.prompt.includes(Resources.formatOwnCompactionSummary("The notes are written.")), next.prompt);
    Assert.isFalse(next.prompt.includes("write the release notes"), next.prompt);
    Assert.isTrue(next.prompt.includes("plan the migration"), next.prompt);
  }

  @TestMethod
  public async replacesTheChatsTeammatesSessionOfAToolThatCannotRewriteIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    delete host.adapter.compactSessionAsync;
    const chat = await host.createChatAsync();
    const provider = await host.providerOfAsync();
    const requested = new RequestedSettings(host.adapter.descriptor.id, null, null);
    host.adapter.detailTexts = ["The notes are written."];
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "write the release notes", null, null), requested, provider.id));
    await host.engine.waitForIdle();
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "/compact", null, null), requested, provider.id));
    await host.engine.waitForIdle();

    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "plan the migration", null, null), requested, provider.id));
    await host.engine.waitForIdle();

    const next = Listed.at(host.adapter.requests, -1);
    const answer = Listed.at(await OwnCompactionsTests.chatAsync(host, chat.id), -3);
    Assert.areEqual(Resources.formatOwnCompactionReplaced("Helper"), Listed.at(answer.details, -1).text);
    Assert.isNull(next.resumeNativeSessionId);
    Assert.isTrue(next.prompt.includes(Resources.formatOwnCompactionSummary("The notes are written.")), next.prompt);
  }

  @TestMethod
  public async keepsTheSessionATeammateOpenedAfterAResetWhenALateBackgroundTasksReplyIsPastTheThreshold(): Promise<void> {
    await using host = await CoreHost.createAsync();
    OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    delete host.adapter.compactSessionAsync;
    const chat = await host.createChatAsync();
    const alice = await OwnCompactionsTests.teammateAsync(host);
    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice start the server", alice);
    const listener = host.adapter.lastListener;
    await host.engine.resetSessionAsync(new ChatSessionResetParams(chat.id, alice.id));
    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice plan the migration", alice);

    const [old, opened] = await OwnCompactionsTests.sessionsAsync(host, chat.id);
    await OwnCompactionsTests.endLateTaskAsync(host, listener, old ?? null);
    const member = await host.chats.findMemberAsync(new ChatMemberParams(chat.id, alice.id));
    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice go on", alice);

    Assert.isDefined(opened);
    Assert.areEqual(opened, member?.nativeSessionId);
    Assert.areEqual([old, opened, old, opened].join(","), (await OwnCompactionsTests.sessionsAsync(host, chat.id)).join(","));
    Assert.areEqual(opened, Listed.at(host.adapter.requests, -1).resumeNativeSessionId);
    Assert.isFalse(await OwnCompactionsTests.hasCompactionNoteAsync(host, chat.id));
  }

  @TestMethod
  public async keepsTheDefaultTeammatesSessionOpenedAfterAResetWhenALateBackgroundTasksReplyIsPastTheThreshold(): Promise<void> {
    await using host = await CoreHost.createAsync();
    OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    delete host.adapter.compactSessionAsync;
    const chat = await host.createChatAsync();
    await OwnCompactionsTests.askDefaultAsync(host, chat.id, "start the server");
    const listener = host.adapter.lastListener;
    await host.engine.resetSessionAsync(new ChatSessionResetParams(chat.id, null));
    await OwnCompactionsTests.askDefaultAsync(host, chat.id, "plan the migration");

    const [old, opened] = await OwnCompactionsTests.sessionsAsync(host, chat.id);
    await OwnCompactionsTests.endLateTaskAsync(host, listener, old ?? null);
    await OwnCompactionsTests.askDefaultAsync(host, chat.id, "go on");

    Assert.isDefined(opened);
    Assert.areEqual([old, opened, old, opened].join(","), (await OwnCompactionsTests.sessionsAsync(host, chat.id)).join(","));
    Assert.areEqual(opened, Listed.at(host.adapter.requests, -1).resumeNativeSessionId);
    Assert.isFalse(await OwnCompactionsTests.hasCompactionNoteAsync(host, chat.id));
  }

  @TestMethod
  public async compactsNothingInAToolsOwnSessionAfterAReplyPastTheThresholdThatStillRanWhenItsContextWasReset(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const compactions = OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));

    await OwnCompactionsTests.resetWhileAReplyPastTheThresholdRunsAsync(host);

    Assert.areEqual(0, compactions.length);
  }

  @TestMethod
  public async startsNoSessionFromASummaryAfterAReplyPastTheThresholdThatStillRanWhenItsContextWasReset(): Promise<void> {
    await using host = await CoreHost.createAsync();
    OwnCompactionsTests.compactingKind(host, AbilityCell.works(AbilitySource.Outside));
    host.adapter.compactsOwnSessionAt = (windowTokens: number): boolean => windowTokens > 100_000;
    delete host.adapter.compactSessionAsync;

    await OwnCompactionsTests.resetWhileAReplyPastTheThresholdRunsAsync(host);
  }

  @TestMethod
  public async postsTheNoteOfAReplacedSessionWhoseTeammateLeftTheChatWhileItsSummaryWasWritten(): Promise<void> {
    await using host = await CoreHost.createAsync();
    OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    delete host.adapter.compactSessionAsync;
    const held = OwnCompactionsTests.holdSummaries(host);
    const chat = await host.createChatAsync();
    const alice = await OwnCompactionsTests.teammateAsync(host);
    host.adapter.usage = new ReplyUsage(90_000, 500, null, new ContextUsage(90_000, 100_000, null));
    await OwnCompactionsTests.sendAsync(host, chat.id, "@Alice write the release notes", alice);
    await held.reached.promise;
    host.adapter.usage = null;

    await host.chats.removeMemberAsync(new ChatMemberParams(chat.id, alice.id));
    held.released.resolve();
    await host.engine.waitForIdle();

    Assert.isTrue(await OwnCompactionsTests.hasCompactionNoteAsync(host, chat.id));
    Assert.isNull(await host.chats.findMemberAsync(new ChatMemberParams(chat.id, alice.id)));
  }

  @TestMethod
  public async compactsASessionWhoseToolSaysItLeavesThatWindowToTeamRun(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const compactions = OwnCompactionsTests.compactingKind(host, AbilityCell.works(AbilitySource.Outside));
    host.adapter.compactsOwnSessionAt = (windowTokens: number): boolean => windowTokens >= 200_000;
    const chat = await host.createChatAsync();
    const alice = await OwnCompactionsTests.teammateAsync(host);
    host.adapter.usage = new ReplyUsage(290_000, 500, null, new ContextUsage(290_000, 300_000, null));
    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice write the release notes", alice);
    const kept = compactions.length;
    host.adapter.usage = new ReplyUsage(90_000, 500, null, new ContextUsage(90_000, 100_000, null));

    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice shorten them", alice);

    Assert.areEqual("0,1", [kept, compactions.length].join(","));
  }

  @TestMethod
  public async compactsTheChatsTeammatesSessionPastItsThresholdAndOnCompact(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const compactions = OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    const chat = await host.createChatAsync();
    const provider = await host.providerOfAsync();
    const requested = new RequestedSettings(host.adapter.descriptor.id, null, null);
    host.adapter.usage = new ReplyUsage(90_000, 500, null, new ContextUsage(90_000, 100_000, null));
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "write the release notes", null, null), requested, provider.id));
    await host.engine.waitForIdle();
    host.adapter.usage = null;

    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "/compact", null, null), requested, provider.id));
    await host.engine.waitForIdle();

    const listed = await OwnCompactionsTests.chatAsync(host, chat.id);
    const divider = listed.filter(t => t.author === MessageAuthor.TeamRun);
    const answer = listed.at(-1);
    Assert.areEqual(2, compactions.length);
    Assert.areEqual(1, divider.length);
    Assert.areEqual(Resources.formatOwnCompaction("Helper"), divider[0]?.details[0]?.text);
    Assert.isTrue(JSON.stringify(divider[0]?.details[0]?.payload).includes(`"teammateId":"${await host.answererAsync(chat.id)}"`), JSON.stringify(divider[0]?.details[0]?.payload));
    Assert.areEqual(Resources.formatOwnCompaction("Helper"), answer?.details.at(-1)?.text);
  }

  private static async resetWhileAReplyPastTheThresholdRunsAsync(host: CoreHost): Promise<void> {
    const alice = await OwnCompactionsTests.teammateAsync(host);
    for (const teammate of [alice, null]) {
      const chat = await host.createChatAsync();
      const askAsync = (text: string): Promise<void> => Object.isNull(teammate)
        ? OwnCompactionsTests.askDefaultAsync(host, chat.id, text)
        : OwnCompactionsTests.askAsync(host, chat.id, `@Alice ${text}`, teammate);
      const reached = Promise.withResolvers<void>();
      const released = Promise.withResolvers<void>();
      host.adapter.holdTurn = async request => {
        if (request.isolated)
          return;
        reached.resolve();
        await released.promise;
      };
      host.adapter.usage = new ReplyUsage(90_000, 500, null, new ContextUsage(90_000, 100_000, null));
      const asked = askAsync("write the release notes");
      await reached.promise;
      await host.engine.resetSessionAsync(new ChatSessionResetParams(chat.id, teammate?.id ?? null));
      released.resolve();
      await asked;
      host.adapter.usage = null;

      await askAsync("plan the migration");

      const next = Listed.at(host.adapter.requests.filter(t => !t.isolated), -1);
      Assert.isFalse(await OwnCompactionsTests.hasCompactionNoteAsync(host, chat.id));
      Assert.isNull(next.resumeNativeSessionId);
      Assert.isTrue(next.prompt.includes("plan the migration"), next.prompt);
      Assert.isFalse(next.prompt.includes("write the release notes"), next.prompt);
      Assert.isFalse(next.prompt.includes(Resources.formatOwnCompactionSummary(String.empty)), next.prompt);
    }
  }

  private static holdSummaries(host: CoreHost): HeldSummaries {
    const ask = host.adapter.askIsolated;
    if (Object.isUndefined(ask))
      throw new Error("The fake provider runs no isolated turns.");
    const held = new HeldSummaries();
    host.adapter.askIsolated = async (request, listener, signal) => {
      if (!request.prompt.startsWith(Resources.formatOwnSummaryPrompt(String.empty)))
        return await ask(request, listener, signal);
      held.reached.resolve();
      await Promise.race([held.released.promise, new Promise<void>(resolve => signal.addEventListener("abort", () => resolve(), { once: true }))]);
      return await ask(request, listener, signal);
    };
    return held;
  }

  private static async teammateAsync(host: CoreHost, name: string = "Alice"): Promise<Teammate> {
    return await host.teammates.createAsync(new TeammateCreateParams(name, `${name}'s role`, (await host.providerOfAsync()).id, Harness.Provider, null, null));
  }

  private static sendAsync(host: CoreHost, chatId: string, text: string, teammate: Teammate): Promise<MessageSendResult> {
    return host.engine.sendAsync(new MessageSendParams(chatId, text, null, null, [], [teammate.id]));
  }

  private static dueAt(host: CoreHost, milliseconds: number): number {
    return host.timer.pendingWithin(milliseconds) - host.timer.pendingWithin(milliseconds - 1);
  }

  private static async hasCompactionNoteAsync(host: CoreHost, chatId: string): Promise<boolean> {
    return (await OwnCompactionsTests.chatAsync(host, chatId)).some(t => t.details.some(d => JSON.stringify(d.payload)
      .includes(ProtocolResources.sessionCompactedSource)));
  }

  private static turnClosed(host: CoreHost): Promise<void> {
    const activity = host.context.projectActivity;
    const leave = activity.leave.bind(activity);
    return new Promise<void>(resolve => {
      activity.leave = (id: string): void => {
        leave(id);
        activity.leave = leave;
        resolve();
      };
    });
  }

  private static async askAsync(host: CoreHost, chatId: string, text: string, teammate: Teammate): Promise<void> {
    await host.engine.sendAsync(new MessageSendParams(chatId, text, null, null, [], [teammate.id]));
    await host.engine.waitForIdle();
  }

  private static async askDefaultAsync(host: CoreHost, chatId: string, text: string): Promise<void> {
    const requested = new RequestedSettings(host.adapter.descriptor.id, null, null);
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chatId, text, null, null), requested, (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
  }

  private static async sessionsAsync(host: CoreHost, chatId: string): Promise<readonly string[]> {
    return (await OwnCompactionsTests.chatAsync(host, chatId)).filter(t => t.author === MessageAuthor.Provider).map(t => t.provenance?.nativeSessionId ?? "none");
  }

  private static async endLateTaskAsync(host: CoreHost, listener: ITurnListener | null, session: string | null): Promise<void> {
    Assert.isNotNull(listener);
    const wake = await listener.onWakeAsync(new TurnWake("item-1", "npm run dev", false, null, false, true));
    Assert.isNotNull(wake);
    await wake.onUsageAsync(new ReplyUsage(90_000, 500, null, new ContextUsage(90_000, 100_000, null)));
    wake.end(new TurnResult(TurnOutcome.Completed, session, new ObservedSettings("fake", null, null, null), null, "turn-woken"));
    await host.engine.waitForIdle();
  }

  private static withoutAskedAt(detail: MessageDetail): MessageDetail {
    const payload: JsonValue = detail.payload;
    const kept: JsonObject = OwnCompactionsTests.isJsonObject(payload) ? { ...payload, [Resources.summaryAskedAtField]: null } : {};
    return new MessageDetail(detail.sequence, detail.kind, detail.text, kept, detail.createdAt, detail.parentSequence, detail.clips, detail.cuts);
  }

  private static isJsonObject(value: JsonValue): value is JsonObject {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }

  private static chatAsync(host: CoreHost, chatId: string): Promise<readonly Message[]> {
    return host.messages.listAsync(new MessageListParams(chatId, null));
  }
}
