/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Resources, type SessionCompaction } from "@noldova/teamrun.core";
import {
  AbilityCell, AbilitySource, ContextUsage, Harness, type Message, MessageAuthor, MessageListParams, MessageSendParams, ProviderAbilities, ProviderAbility,
  ProviderKind, Resources as ProtocolResources, ReplyUsage, type Teammate, TeammateCreateParams
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";

@TestClass
export class OwnCompactionsTests {
  @TestMethod
  public async compactsASessionPastItsThresholdAfterTheTurnAndTheNextTurnResumesItAfterTheDivider(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const compactions = OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    const chat = await host.createConversationAsync();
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
  public async compactsPastTheLowerOf85PercentAndTheWindowLess16000AndKeepsAtMost20000OrAQuarter(): Promise<void> {
    const cases: readonly (readonly [number, number, string])[] = [[100_000, 83_999, ""], [100_000, 84_000, "20000"], [200_000, 165_000, ""],
      [200_000, 175_000, "20000"], [40_000, 30_000, "10000"]];
    const seen: string[] = [];
    for (const [window, used] of cases) {
      await using host = await CoreHost.createAsync();
      const compactions = OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
      const chat = await host.createConversationAsync();
      const alice = await OwnCompactionsTests.teammateAsync(host);
      host.adapter.usage = new ReplyUsage(used, 500, null, new ContextUsage(used, window, null));
      await OwnCompactionsTests.askAsync(host, chat.id, "@Alice write the release notes", alice);
      host.adapter.usage = null;

      await OwnCompactionsTests.askAsync(host, chat.id, "@Alice shorten them", alice);

      seen.push(compactions.map(t => String(t.keptTokens)).join(","));
    }
    Assert.areEqual(cases.map(t => t[2]).join("|"), seen.join("|"));
  }

  @TestMethod
  public async estimatesTheUsedTokensFromTheTranscriptWhenTheToolGivesNoneAgainstTheChosenWindow(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const compactions = OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    const chat = await host.createConversationAsync();
    const provider = await host.providerOfAsync();
    const params = new TeammateCreateParams("Alice", null, provider.id, Harness.Provider, "fake-small", null, null, null, 200_000);
    const alice = await host.teammates.createAsync(params);
    await OwnCompactionsTests.askAsync(host, chat.id, `@Alice read ${"x".repeat(400_000)}`, alice);
    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice and now?", alice);
    const small = compactions.length;

    await OwnCompactionsTests.askAsync(host, chat.id, `@Alice read ${"x".repeat(700_000)}`, alice);
    await OwnCompactionsTests.askAsync(host, chat.id, "@Alice and now?", alice);

    Assert.areEqual("0,1", [small, compactions.length].join(","));
  }

  @TestMethod
  public async leavesASessionWhoseToolCompactsOnItsOwnOrIsUnchecked(): Promise<void> {
    for (const cell of [AbilityCell.works(AbilitySource.Acp), AbilityCell.notChecked("not seen yet")]) {
      await using host = await CoreHost.createAsync();
      const compactions = OwnCompactionsTests.compactingKind(host, cell);
      const chat = await host.createConversationAsync();
      const alice = await OwnCompactionsTests.teammateAsync(host);
      host.adapter.usage = new ReplyUsage(95_000, 500, null, new ContextUsage(95_000, 100_000, null));
      await OwnCompactionsTests.askAsync(host, chat.id, "@Alice write the release notes", alice);
      host.adapter.usage = null;

      await OwnCompactionsTests.askAsync(host, chat.id, "@Alice shorten them", alice);

      Assert.areEqual(0, compactions.length);
    }
  }

  @TestMethod
  public async compactsAtOnceOnCompactAndSaysSoWhenTheSummaryTurnGivesNothing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const compactions = OwnCompactionsTests.compactingKind(host, AbilityCell.cannot("it has no compaction of its own"));
    const chat = await host.createConversationAsync();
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

  private static async teammateAsync(host: CoreHost): Promise<Teammate> {
    return await host.teammates.createAsync(new TeammateCreateParams("Alice", "Alice's role", (await host.providerOfAsync()).id, Harness.Provider, null, null));
  }

  private static async askAsync(host: CoreHost, chatId: string, text: string, teammate: Teammate): Promise<void> {
    await host.engine.sendAsync(new MessageSendParams(chatId, text, null, null, [], [teammate.id]));
    await host.engine.waitForIdle();
  }

  private static chatAsync(host: CoreHost, chatId: string): Promise<readonly Message[]> {
    return host.messages.listAsync(new MessageListParams(chatId, null));
  }
}
