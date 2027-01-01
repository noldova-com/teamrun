/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { join } from "node:path";

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ChatEngine, SessionCarry, UsageLimit } from "@noldova/teamrun.core";
import {
  AccountOrder, type Chat, ChatMemberParams, ChatMemberSettings, ChatMemberSettingsParams, DetailKind, EventName, Harness, Message,
  MessageIdParams, MessageListParams, MessageSendParams,
  PlanWindow, PlanWindowName, type Provider, ProviderCreateParams, ProviderEnabledParams, ProviderIdParams, ProviderListModelsParams, type Teammate,
  TeammateCreateParams, TeammateFallback, TeammateMoveToParams, TeammateUpdateParams
} from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { CoreHost } from "../../fixtures/core-host.fixture.js";

@TestClass
export class AccountOrdersTests {
  @TestMethod
  public async movesTheRepliesOneLimitStopsAtOnceToTheSameNextAccount(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = await AccountOrdersTests.providersAsync(host);
    await AccountOrdersTests.orderAsync(host, [work, spare, third]);
    const teammates = [await AccountOrdersTests.teammateAsync(host, "Alice", work), await AccountOrdersTests.teammateAsync(host, "Bob", spare),
      await AccountOrdersTests.teammateAsync(host, "Carol", third)];
    const chats = [await host.createChatAsync(), await host.createChatAsync(), await host.createChatAsync()];
    host.adapter.limits.set(work.id, new UsageLimit(null));
    const together = Promise.withResolvers<void>();
    host.adapter.holdTurn = async () => {
      if (host.adapter.requests.length >= teammates.length)
        together.resolve();
      await together.promise;
    };

    await Promise.all(teammates.map((t, index) => AccountOrdersTests.sendAsync(host, chats[index] ?? null, t)));
    await host.engine.waitForIdle();

    Assert.areEqual("Work,Work,Work,Spare,Spare,Spare", AccountOrdersTests.accountsOf(host));
    Assert.areEqual("Spare", await AccountOrdersTests.inUseAsync(host));
    const moved = "All Fake provider teammates moved to Spare because Work reached its usage limit";
    const now = "All Fake provider teammates now use Work";
    const shown: string[] = [];
    for (const chat of chats)
      shown.push(await AccountOrdersTests.shownAsync(host, chat));
    Assert.areEqual([`Moved,Completed|${moved}`, `Moved,Completed|${now}|${moved}`, `Moved,Completed|${now}|${moved}`].join("\n"), shown.join("\n"));
  }

  @TestMethod
  public async startsTheRepliesThatWaitOrComeInDuringAMoveOnTheAccountItGoesTo(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = await AccountOrdersTests.providersAsync(host);
    AccountOrdersTests.reset(host, spare, 2);
    AccountOrdersTests.reset(host, third, 5);
    await AccountOrdersTests.orderAsync(host, [work, spare, third], [], true);
    const alice = await AccountOrdersTests.teammateAsync(host, "Alice", work);
    const bob = await AccountOrdersTests.teammateAsync(host, "Bob", work);
    const carol = await AccountOrdersTests.teammateAsync(host, "Carol", work);
    const [chat, other] = [await host.createChatAsync(), await host.createChatAsync()];
    host.adapter.limits.set(work.id, new UsageLimit(null));
    const started = Promise.withResolvers<void>();
    host.adapter.holdTurn = (): Promise<void> => {
      if (host.adapter.requests.length > 1)
        started.resolve();
      return Promise.resolve();
    };
    const inUse: (string | null)[] = [];
    host.adapter.carrySession = async (): Promise<SessionCarry> => {
      inUse.push(await AccountOrdersTests.inUseAsync(host));
      AccountOrdersTests.reset(host, third, 1);
      await AccountOrdersTests.sendAsync(host, other, carol);
      await started.promise;
      return SessionCarry.Carried;
    };

    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice @Bob go on", null, null, [], [alice.id, bob.id]));
    await host.engine.waitForIdle();

    Assert.areEqual("Spare", inUse.join());
    Assert.areEqual("Work,Spare,Spare,Spare", AccountOrdersTests.accountsOf(host));
    Assert.areEqual("Spare", await AccountOrdersTests.inUseAsync(host));
  }

  @TestMethod
  public async staysOnAnAccountUntilItIsUsedUpAndThenGoesRoundTheList(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = await AccountOrdersTests.providersAsync(host);
    await AccountOrdersTests.orderAsync(host, [work, spare, third]);
    const bob = await AccountOrdersTests.teammateAsync(host, "Bob", work);
    const chat = await host.createChatAsync();
    const used: (string | null)[] = [];

    for (const full of [work, null, spare, third]) {
      host.adapter.limits.clear();
      for (const account of [work, spare, third])
        host.planUsage.record("fake", account.id, [new PlanWindow(PlanWindowName.Weekly, 10, null)], new Date(host.timer.now()).toISOString());
      if (!Object.isNull(full))
        host.adapter.limits.set(full.id, new UsageLimit(null));
      host.timer.advance(1_000);
      await AccountOrdersTests.askAsync(host, chat, bob);
      used.push(await AccountOrdersTests.inUseAsync(host));
    }

    Assert.areEqual("Spare,Spare,Third,Work", used.join());
  }

  @TestMethod
  public async goesOnWithTheAccountThatResetsSoonestWhileThatIsOn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = await AccountOrdersTests.providersAsync(host);
    AccountOrdersTests.reset(host, spare, 5);
    AccountOrdersTests.reset(host, third, 2);
    await AccountOrdersTests.orderAsync(host, [work, spare, third], [], true);
    const bob = await AccountOrdersTests.teammateAsync(host, "Bob", work);
    host.adapter.limits.set(work.id, new UsageLimit(null));

    await AccountOrdersTests.askAsync(host, await host.createChatAsync(), bob);

    Assert.areEqual("Work,Third", AccountOrdersTests.accountsOf(host));
  }

  @TestMethod
  @TestData(false, "Moved,Moved,Completed")
  @TestData(true, "Moved,Moved,Failed")
  public async goesOnWithATeammatesOwnListAfterTheOrderAndTriesNoAccountTwice(isAllOut: boolean, statuses: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, extra] = await AccountOrdersTests.providersAsync(host);
    AccountOrdersTests.reset(host, spare, 5);
    AccountOrdersTests.reset(host, extra, 1);
    await AccountOrdersTests.orderAsync(host, [work, spare, extra], [extra], true);
    const bob = await AccountOrdersTests.teammateAsync(host, "Bob", work, [spare, extra]);
    for (const account of isAllOut ? [work, spare, extra] : [work, spare])
      host.adapter.limits.set(account.id, new UsageLimit(null));
    const chat = await host.createChatAsync();

    await AccountOrdersTests.askAsync(host, chat, bob);

    Assert.areEqual("Work model-b,Spare model-b,Third fake-small", host.adapter.requests.map(t => `${t.provider?.label} ${t.requested.model}`).join());
    Assert.areEqual(statuses, (await AccountOrdersTests.shownAsync(host, chat)).split("|")[0]);
  }

  @TestMethod
  public async goesOnWithoutAnAccountTurnedOffWhileInUseAndStaysAwayOnceItIsOnAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = await AccountOrdersTests.providersAsync(host);
    await AccountOrdersTests.orderAsync(host, [work, spare, third]);
    const bob = await AccountOrdersTests.teammateAsync(host, "Bob", work);
    const chat = await host.createChatAsync();
    await AccountOrdersTests.askAsync(host, chat, bob);
    await host.providers.setEnabledAsync(new ProviderEnabledParams(work.id, false));
    await AccountOrdersTests.askAsync(host, chat, bob);
    await host.providers.setEnabledAsync(new ProviderEnabledParams(work.id, true));

    await AccountOrdersTests.askAsync(host, chat, bob);

    Assert.areEqual("Work,Spare,Spare", AccountOrdersTests.accountsOf(host));
    Assert.areEqual("Completed,Completed,Completed|All Fake provider teammates moved to Spare because Work is turned off",
      await AccountOrdersTests.shownAsync(host, chat));
  }

  @TestMethod
  public async letsTheNextAccountTakeThePlaceOfARemovedOneForEveryTeammateThatFollowsTheOrder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = await AccountOrdersTests.providersAsync(host);
    await AccountOrdersTests.orderAsync(host, [work, spare, third]);
    await host.engine.useAccountAsync(new ProviderIdParams(spare.id));
    const alice = await AccountOrdersTests.teammateAsync(host, "Alice", work);
    const bob = await AccountOrdersTests.teammateAsync(host, "Bob", spare);
    const chat = await host.createChatAsync();
    await AccountOrdersTests.askAsync(host, chat, alice);
    await AccountOrdersTests.askAsync(host, chat, bob);
    const labels = new Map([work, spare, third].map(t => [t.id, t.label]));

    const preview = await host.engine.previewProviderRemovalAsync(new ProviderIdParams(spare.id));
    await host.engine.deleteProviderAsync(new ProviderIdParams(spare.id));
    await AccountOrdersTests.askAsync(host, chat, alice);
    await AccountOrdersTests.askAsync(host, chat, bob);

    const [order] = await host.engine.listAccountOrdersAsync();
    const owns = [await host.teammates.findAsync(alice.id), await host.teammates.findAsync(bob.id)];
    Assert.areEqual("WorksOn Third,Own Third", preview.map(t => `${t.use} ${labels.get(t.goesOnWith?.providerId ?? String.empty)}`).join());
    Assert.areEqual("Spare,Spare,Third,Third", AccountOrdersTests.accountsOf(host));
    Assert.areEqual("Work,Third", owns.map(t => labels.get(t?.providerId ?? String.empty)).join());
    Assert.areEqual([work.id, third.id].join(), order?.providerIds.join());
    Assert.areEqual("false,null|false,null", owns.map(t => [t?.sustain, t?.worksOn ?? null].map(u => String(u)).join()).join("|"));
  }

  @TestMethod
  public async leavesATeammateOnTheOneAccountLeftWhenTheOrdersOtherOneIsRemoved(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare] = await AccountOrdersTests.providersAsync(host);
    await AccountOrdersTests.orderAsync(host, [work, spare]);
    const bob = await AccountOrdersTests.teammateAsync(host, "Bob", work);
    await host.engine.moveTeammatesAsync(new TeammateMoveToParams([bob.id], null, work.id));

    await host.engine.deleteProviderAsync(new ProviderIdParams(work.id));
    await AccountOrdersTests.askAsync(host, await host.createChatAsync(), bob);

    Assert.areEqual("Spare", AccountOrdersTests.accountsOf(host));
    Assert.isNull((await host.teammates.findAsync(bob.id))?.worksOn);
  }

  @TestMethod
  public async keepsTheOrderAndTheAccountInUseThroughARestart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = await AccountOrdersTests.providersAsync(host);
    await AccountOrdersTests.orderAsync(host, [third, work, spare], [], true);
    await host.engine.useAccountAsync(new ProviderIdParams(spare.id));
    const bob = await AccountOrdersTests.teammateAsync(host, "Bob", work);
    const chat = await host.createChatAsync();
    const before = await host.engine.listAccountOrdersAsync();
    await host.engine.shutdown();
    const engine = new ChatEngine(host.context, host.projects, host.chats, host.messages, host.approvals, host.providers, host.teammates, host.registry,
      host.events, null, undefined, null, undefined, host.tasks, null, null, null, null, null, null, undefined, undefined, host.timer);

    const after = await engine.listAccountOrdersAsync();
    await engine.sendAsync(new MessageSendParams(chat.id, "@Bob go on", null, null, [], [bob.id]));
    await engine.waitForIdle();
    await engine.shutdown();

    const expected = new AccountOrder("fake", true, [third.id, work.id, spare.id], [], true, spare.id);
    Assert.areEqual(JSON.stringify([expected.toJson()]), JSON.stringify(after.map(t => t.toJson())));
    Assert.areEqual(JSON.stringify(before.map(t => t.toJson())), JSON.stringify(after.map(t => t.toJson())));
    Assert.areEqual("Spare", AccountOrdersTests.accountsOf(host));
  }

  @TestMethod
  public async putsEveryTeammateOnTheAccountThePersonUsesAndSaysSo(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = await AccountOrdersTests.providersAsync(host);
    await AccountOrdersTests.orderAsync(host, [work, spare, third], [third]);
    const bob = await AccountOrdersTests.teammateAsync(host, "Bob", work);
    const chat = await host.createChatAsync();
    await AccountOrdersTests.askAsync(host, chat, bob);

    await host.engine.useAccountAsync(new ProviderIdParams(spare.id));
    await AccountOrdersTests.askAsync(host, chat, bob);
    const refused = await Assert.throwsAsync(() => host.engine.useAccountAsync(new ProviderIdParams(third.id)), ServiceException);

    Assert.areEqual("Work,Spare", AccountOrdersTests.accountsOf(host));
    Assert.areEqual("Completed,Completed|All Fake provider teammates now use Spare", await AccountOrdersTests.shownAsync(host, chat));
    Assert.areEqual("This account isn't in an order of accounts that is switched on.", refused.info.message);
  }

  @TestMethod
  public async startsOnTheAccountThePersonUsesWhileAReplyLooksForTheNextOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = await AccountOrdersTests.providersAsync(host);
    AccountOrdersTests.reset(host, spare, 1);
    AccountOrdersTests.reset(host, work, 5, 100);
    host.timer.jump(2 * 3_600_000);
    await AccountOrdersTests.orderAsync(host, [work, spare, third]);
    await host.engine.useAccountAsync(new ProviderIdParams(work.id));
    const bob = await AccountOrdersTests.teammateAsync(host, "Bob", work);
    const before: (string | null)[] = [];
    host.adapter.readPlanUsage = async (): Promise<null> => {
      before.push(await AccountOrdersTests.inUseAsync(host));
      await host.engine.useAccountAsync(new ProviderIdParams(third.id));
      return null;
    };

    await AccountOrdersTests.askAsync(host, await host.createChatAsync(), bob);

    Assert.areEqual("Work", before.join());
    Assert.areEqual("Third", AccountOrdersTests.accountsOf(host));
    Assert.areEqual("Third", await AccountOrdersTests.inUseAsync(host));
  }

  @TestMethod
  public async keepsTheAccountInUseWhenTheOrderIsSavedAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = await AccountOrdersTests.providersAsync(host);
    await AccountOrdersTests.orderAsync(host, [work, spare, third]);
    await host.engine.useAccountAsync(new ProviderIdParams(spare.id));

    await AccountOrdersTests.orderAsync(host, [third, spare, work]);
    const kept = await AccountOrdersTests.inUseAsync(host);
    await AccountOrdersTests.orderAsync(host, [third, spare, work], [spare]);

    Assert.areEqual("Spare,Work", [kept, await AccountOrdersTests.inUseAsync(host)].join());
  }

  @TestMethod
  public async leavesTheAccountAChatOrAMoveByHandChoseAndGoesOnWithTheOrderOnceThatOneIsUsedUp(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = await AccountOrdersTests.providersAsync(host);
    await AccountOrdersTests.orderAsync(host, [work, spare, third]);
    const bob = await AccountOrdersTests.teammateAsync(host, "Bob", work);
    const [chat, chosen] = [await host.createChatAsync(), await host.createChatAsync()];
    await host.chats.addMemberAsync(new ChatMemberParams(chosen.id, bob.id));
    await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chosen.id, bob.id, new ChatMemberSettings(null, null, null, spare.id)));
    await host.engine.moveTeammatesAsync(new TeammateMoveToParams([bob.id], null, third.id));

    await AccountOrdersTests.askAsync(host, chat, bob);
    await AccountOrdersTests.askAsync(host, chosen, bob);
    host.adapter.limits.set(third.id, new UsageLimit(null));
    await AccountOrdersTests.askAsync(host, chat, bob);

    Assert.areEqual("Third,Spare,Third,Work", AccountOrdersTests.accountsOf(host));
    Assert.areEqual("Work", await AccountOrdersTests.inUseAsync(host));
    Assert.isNull((await host.teammates.findAsync(bob.id))?.worksOn);
  }

  @TestMethod
  public async handsNoWorkOffWhileAnAccountOfTheOrderHasUsage(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = await AccountOrdersTests.providersAsync(host);
    await AccountOrdersTests.orderAsync(host, [work, spare]);
    const alice = await AccountOrdersTests.teammateAsync(host, "Alice", third);
    const bob = await AccountOrdersTests.teammateAsync(host, "Bob", work);
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { usageHandOffs: [alice.id] }));
    const chat = await host.createChatAsync();
    for (const member of [alice, bob])
      await host.chats.addMemberAsync(new ChatMemberParams(chat.id, member.id));
    host.adapter.limits.set(work.id, new UsageLimit(null));

    await AccountOrdersTests.askAsync(host, chat, bob);
    await AccountOrdersTests.askAsync(host, chat, bob);

    Assert.areEqual("Work,Spare,Spare", AccountOrdersTests.accountsOf(host));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async keepsAnAccountChosenByHandWhenTheTeammateIsRenamed(isInChat: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = await AccountOrdersTests.providersAsync(host);
    await AccountOrdersTests.orderAsync(host, [work, spare, third]);
    const bob = await AccountOrdersTests.teammateAsync(host, "Bob", work);
    const chat = await host.createChatAsync();
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, bob.id));
    await host.engine.moveTeammatesAsync(new TeammateMoveToParams([bob.id], isInChat ? chat.id : null, third.id));

    const renamed = await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { name: "Bea", role: "Tests" }));
    await AccountOrdersTests.askAsync(host, chat, renamed);

    Assert.isFalse(renamed.sustain);
    Assert.areEqual("Third", AccountOrdersTests.accountsOf(host));
    Assert.areEqual("Work", await AccountOrdersTests.inUseAsync(host));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async staysOnTheEntryOfItsOwnListItWentOnWithUntilTheOrderHasUsageAgain(soonest: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = await AccountOrdersTests.providersAsync(host);
    const fourth = await host.createProviderAsync("fake", "Fourth");
    await AccountOrdersTests.orderAsync(host, [work, spare, third, fourth], [third, fourth]);
    const { id } = await AccountOrdersTests.teammateAsync(host, "Bob", work, [third, fourth]);
    const bob = await host.teammates.updateAsync(TeammateUpdateParams.of(id, { resetsSoonestFirst: soonest }));
    const chat = await host.createChatAsync();
    AccountOrdersTests.reset(host, third, 1);
    AccountOrdersTests.reset(host, fourth, 5);
    for (const account of [work, spare, third])
      host.adapter.limits.set(account.id, new UsageLimit(null));
    await AccountOrdersTests.askAsync(host, chat, bob);
    const listed = (await host.teammates.findAsync(bob.id))?.worksOn?.providerId;

    for (const account of [third, work]) {
      host.timer.advance(1_000);
      host.adapter.limits.delete(account.id);
      AccountOrdersTests.reset(host, account, 1);
      await AccountOrdersTests.askAsync(host, chat, bob);
    }

    Assert.areEqual("Work,Spare,Third,Fourth,Fourth,Work", AccountOrdersTests.accountsOf(host));
    Assert.areEqual(fourth.id, listed);
    Assert.isNull((await host.teammates.findAsync(bob.id))?.worksOn);
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async takesTheAccountThatTakesARemovedOnesPlaceOutOfTheTeammatesOwnList(sustain: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = await AccountOrdersTests.providersAsync(host);
    await AccountOrdersTests.orderAsync(host, [work, spare, third], [third]);
    const { id } = await AccountOrdersTests.teammateAsync(host, "Bob", work);
    const fallbacks = [new TeammateFallback(spare.id, "model-b", "low"), new TeammateFallback(third.id, "fake-small", "low")];
    await host.teammates.updateAsync(TeammateUpdateParams.of(id, { sustain, fallbacks }));

    await host.engine.deleteProviderAsync(new ProviderIdParams(work.id));

    const bob = await host.teammates.findAsync(id);
    Assert.areEqual([spare.id, third.id].join(), [bob?.providerId, ...bob?.fallbacks.map(t => t.providerId) ?? []].join());
    Assert.areEqual(sustain, bob?.sustain);
  }

  @TestMethod
  @TestData("Spare", "Work,Third", "Third", "Moved,Completed|All Fake provider teammates moved to Third because Work reached its usage limit", "")
  @TestData("Spare,Third", "Work", "Work", "Failed", "Work")
  public async skipsAnAccountThatDoesNotOfferTheTeammatesModelAndStaysWhereNoneDoes(lacking: string, used: string, inUse: string,
    shown: string, stopped: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const accounts = await AccountOrdersTests.providersAsync(host);
    for (const account of accounts.filter(t => lacking.split(",").includes(t.label)))
      host.adapter.accountModels.set(account.id, ["fake-small"]);
    await AccountOrdersTests.readModelsAsync(host, accounts);
    await AccountOrdersTests.orderAsync(host, accounts);
    const bob = await AccountOrdersTests.teammateAsync(host, "Bob", accounts[0]);
    host.adapter.limits.set(accounts[0].id, new UsageLimit(null));
    const chat = await host.createChatAsync();

    await AccountOrdersTests.askAsync(host, chat, bob);

    Assert.areEqual(used, AccountOrdersTests.accountsOf(host));
    Assert.areEqual(inUse, await AccountOrdersTests.inUseAsync(host));
    Assert.areEqual(shown, await AccountOrdersTests.shownAsync(host, chat));
    Assert.areEqual(stopped, await AccountOrdersTests.stoppedAsync(host, chat));
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async staysOnTheAccountItWentOnWithWhileItSkipsTheOneInUse(soonest: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = await AccountOrdersTests.providersAsync(host);
    host.adapter.accountModels.set(spare.id, ["fake-small"]);
    await AccountOrdersTests.readModelsAsync(host, [spare]);
    AccountOrdersTests.reset(host, work, 5);
    AccountOrdersTests.reset(host, third, 2);
    await AccountOrdersTests.orderAsync(host, [work, spare, third], [], soonest);
    await host.engine.useAccountAsync(new ProviderIdParams(spare.id));
    const bob = await AccountOrdersTests.teammateAsync(host, "Bob", work);
    const chat = await host.createChatAsync();

    await AccountOrdersTests.askAsync(host, chat, bob);
    AccountOrdersTests.reset(host, third, 9);
    await AccountOrdersTests.askAsync(host, chat, bob);
    host.adapter.limits.set(third.id, new UsageLimit(null));
    await AccountOrdersTests.askAsync(host, chat, bob);
    host.timer.advance(1_000);
    host.adapter.limits.delete(third.id);
    AccountOrdersTests.reset(host, third, 1);
    await AccountOrdersTests.askAsync(host, chat, bob);

    Assert.areEqual("Third,Third,Third,Work,Work", AccountOrdersTests.accountsOf(host));
    Assert.areEqual("Spare", await AccountOrdersTests.inUseAsync(host));
    Assert.areEqual(work.id, (await host.teammates.findAsync(bob.id))?.worksOn?.providerId);
  }

  @TestMethod
  public async saysNoMoveBackToTheOrderWhenEveryAccountIsUsedUp(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = await AccountOrdersTests.providersAsync(host);
    await AccountOrdersTests.orderAsync(host, [work, spare, third], [third]);
    const bob = await AccountOrdersTests.teammateAsync(host, "Bob", work, [third]);
    const chat = await host.createChatAsync();
    for (const account of [work, spare])
      host.adapter.limits.set(account.id, new UsageLimit(null));
    await AccountOrdersTests.askAsync(host, chat, bob);
    host.adapter.limits.set(third.id, new UsageLimit(null));
    await AccountOrdersTests.askAsync(host, chat, bob);
    const before = await AccountOrdersTests.movesAsync(host, chat);

    await AccountOrdersTests.askAsync(host, chat, bob);

    Assert.areEqual("Spare", await AccountOrdersTests.inUseAsync(host));
    Assert.areEqual("Spare", host.adapter.requests.at(-1)?.provider?.label);
    Assert.areEqual(before, await AccountOrdersTests.movesAsync(host, chat));
  }

  @TestMethod
  public async letsATeammateWithoutItsModelOnTheAccountInUseTakeTheNextOneAndLeavesTheOrderThere(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = await AccountOrdersTests.providersAsync(host);
    host.adapter.accountModels.set(spare.id, ["fake-small"]);
    await AccountOrdersTests.readModelsAsync(host, [spare]);
    await AccountOrdersTests.orderAsync(host, [work, spare, third]);
    await host.engine.useAccountAsync(new ProviderIdParams(spare.id));
    const bob = await AccountOrdersTests.teammateAsync(host, "Bob", work);
    const chat = await host.createChatAsync();

    await AccountOrdersTests.askAsync(host, chat, bob);

    Assert.areEqual("Third", AccountOrdersTests.accountsOf(host));
    Assert.areEqual("Spare", await AccountOrdersTests.inUseAsync(host));
    Assert.areEqual("Completed", await AccountOrdersTests.shownAsync(host, chat));
  }

  @TestMethod
  public async goesToAnAccountWhoseLimitsItCannotReadOnlyWhenThePersonUsesIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, , third] = await AccountOrdersTests.providersAsync(host);
    const server = await host.providers.createAsync(new ProviderCreateParams("fake", "Server", join(host.directory.path, "profiles", "Server"),
      "http://127.0.0.1:11434"));
    await AccountOrdersTests.orderAsync(host, [work, server, third]);
    const bob = await AccountOrdersTests.teammateAsync(host, "Bob", work);
    const chat = await host.createChatAsync();
    host.adapter.limits.set(work.id, new UsageLimit(null));
    host.adapter.limits.set(third.id, new UsageLimit(null));

    await AccountOrdersTests.askAsync(host, chat, bob);
    const stopped = await AccountOrdersTests.inUseAsync(host);
    const named = await AccountOrdersTests.stoppedAsync(host, chat);
    await host.engine.useAccountAsync(new ProviderIdParams(server.id));
    await AccountOrdersTests.askAsync(host, chat, bob);
    await AccountOrdersTests.orderAsync(host, [work, server, third], [server]);

    Assert.areEqual("Work,Third,Server", AccountOrdersTests.accountsOf(host));
    Assert.areEqual("Third", stopped);
    Assert.areEqual("Work,Third", named);
    Assert.areEqual("Third", await AccountOrdersTests.inUseAsync(host));
  }

  @TestMethod
  public async startsAReplyBeforeAnotherAccountsModelsAreReadAndGoesByThemOnceTheyAre(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = await AccountOrdersTests.providersAsync(host);
    const hold = Promise.withResolvers<void>();
    host.adapter.accountModels.set(spare.id, ["fake-small"]);
    host.adapter.accountModelHolds.set(spare.id, hold.promise);
    await AccountOrdersTests.orderAsync(host, [work, spare, third]);
    const bob = await AccountOrdersTests.teammateAsync(host, "Bob", work);
    const chat = await host.createChatAsync();

    await AccountOrdersTests.askAsync(host, chat, bob);
    const known = host.kinds.knownModelsOf(spare.id).length;
    hold.resolve();
    await host.until("Spare's models", () => host.kinds.knownModelsOf(spare.id).length > 0);
    host.adapter.limits.set(work.id, new UsageLimit(null));
    await AccountOrdersTests.askAsync(host, chat, bob);

    Assert.areEqual(0, known);
    Assert.areEqual("Work,Work,Third", AccountOrdersTests.accountsOf(host));
  }

  @TestMethod
  public async skipsNoAccountForATeammateOnItsProvidersDefaultModel(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = await AccountOrdersTests.providersAsync(host);
    host.adapter.accountModels.set(spare.id, ["fake-small"]);
    await AccountOrdersTests.readModelsAsync(host, [spare]);
    await AccountOrdersTests.orderAsync(host, [work, spare, third]);
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, work.id, Harness.Provider, null, null));
    const chat = await host.createChatAsync();
    host.adapter.limits.set(work.id, new UsageLimit(null));

    await AccountOrdersTests.askAsync(host, chat, bob);

    Assert.areEqual("Work,Spare", AccountOrdersTests.accountsOf(host));
    Assert.areEqual("Spare", await AccountOrdersTests.inUseAsync(host));
  }

  @TestMethod
  public async sendsATeammateOfARemovedAccountOnToOneThatOffersItsModel(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = await AccountOrdersTests.providersAsync(host);
    host.adapter.accountModels.set(spare.id, ["fake-small"]);
    await AccountOrdersTests.readModelsAsync(host, [spare, third]);
    await AccountOrdersTests.orderAsync(host, [work, spare, third]);
    const bob = await AccountOrdersTests.teammateAsync(host, "Bob", work);

    await host.engine.deleteProviderAsync(new ProviderIdParams(work.id));

    Assert.areEqual(third.id, (await host.teammates.findAsync(bob.id))?.providerId);
  }

  @TestMethod
  public async namesNoAccountOfAReplyUntilItStartsOnOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = await AccountOrdersTests.providersAsync(host);
    await AccountOrdersTests.orderAsync(host, [work, spare, third]);
    const bob = await AccountOrdersTests.teammateAsync(host, "Bob", work);
    const chat = await host.createChatAsync();
    host.adapter.limits.set(work.id, new UsageLimit(null));
    await AccountOrdersTests.askAsync(host, chat, bob);
    const first = host.listener.events.length;

    await AccountOrdersTests.askAsync(host, chat, bob);
    const stayed = host.listener.events.length;
    host.adapter.limits.set(spare.id, new UsageLimit(null));
    await AccountOrdersTests.askAsync(host, chat, bob);

    Assert.areEqual("Pending none,Running none,Running Spare,Completed Spare", await AccountOrdersTests.stepsAsync(host, first, stayed));
    Assert.areEqual("Pending none,Running none,Running Spare,Pending none,Moved Spare,Running none,Running Third,Completed Third",
      await AccountOrdersTests.stepsAsync(host, stayed));
  }

  @TestMethod
  public async namesNoAccountOfAReplyThatIsCanceledWhileItWaits(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = await AccountOrdersTests.providersAsync(host);
    await AccountOrdersTests.orderAsync(host, [work, spare, third]);
    const bob = await AccountOrdersTests.teammateAsync(host, "Bob", work);
    const carol = await AccountOrdersTests.teammateAsync(host, "Carol", third);
    const chat = await host.createChatAsync();
    const [started, ended] = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
    host.adapter.holdTurn = async () => {
      started.resolve();
      await ended.promise;
    };

    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob @Carol go on", null, null, [], [bob.id, carol.id]));
    await started.promise;
    const waiting = (await host.messages.listAsync(new MessageListParams(chat.id, null))).find(t => t.teammateId === carol.id);
    await host.engine.cancelAsync(new MessageIdParams(String(waiting?.id)));
    ended.resolve();
    await host.engine.waitForIdle();
    const stored = await host.messages.findAsync(String(waiting?.id));

    Assert.areEqual("Pending", waiting?.status);
    Assert.areEqual("Cancelled", stored?.status);
    Assert.isTrue(stored?.provenance?.awaitsAccount === true);
    Assert.areEqual("Work", AccountOrdersTests.accountsOf(host));
  }

  private static async stepsAsync(host: CoreHost, from: number, to: number = host.listener.events.length): Promise<string> {
    const providers = await host.providers.listAsync();
    const steps = host.listener.events.slice(from, to).filter(t => t.name === EventName.MessageCreated || t.name === EventName.MessageUpdated)
      .map(t => Message.fromJson(t.payload)).filter(t => !Object.isNull(t.teammateId) && !Object.isNull(t.provenance)).map(t =>
        `${t.status} ${t.provenance?.awaitsAccount === true ? "none" : providers.find(u => u.id === t.provenance?.providerId)?.label}`);
    return steps.filter((t, index) => t !== steps[index - 1]).join();
  }

  private static async providersAsync(host: CoreHost): Promise<readonly [Provider, Provider, Provider]> {
    host.adapter.reportLimits();
    host.adapter.models = ["fake-small", "fake-large", "model-b"];
    return [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("fake", "Spare"), await host.createProviderAsync("fake", "Third")];
  }

  private static async readModelsAsync(host: CoreHost, accounts: readonly Provider[]): Promise<void> {
    for (const account of accounts)
      await host.kinds.modelCatalogAsync(new ProviderListModelsParams("fake", account.id));
  }

  private static async orderAsync(host: CoreHost, accounts: readonly Provider[], leftOut: readonly Provider[] = [], soonest: boolean = false): Promise<void> {
    await host.engine.saveAccountOrderAsync(new AccountOrder("fake", true, accounts.map(t => t.id), leftOut.map(t => t.id), soonest));
  }

  private static async teammateAsync(host: CoreHost, name: string, own: Provider, entries: readonly Provider[] = []): Promise<Teammate> {
    const { id } = await host.teammates.createAsync(new TeammateCreateParams(name, null, own.id, Harness.Provider, "model-b", "low"));
    const fallbacks = entries.map(t => new TeammateFallback(t.id, "fake-small", "low"));
    return host.teammates.updateAsync(TeammateUpdateParams.of(id, { sustain: entries.length > 0, fallbacks }));
  }

  private static reset(host: CoreHost, provider: Provider, hours: number, used: number = 10): void {
    const resetsAt = new Date(host.timer.now() + hours * 3_600_000).toISOString();
    host.planUsage.record("fake", provider.id, [new PlanWindow(PlanWindowName.Weekly, used, resetsAt)], new Date(host.timer.now()).toISOString());
  }

  private static async sendAsync(host: CoreHost, chat: Chat | null, teammate: Teammate): Promise<void> {
    await host.engine.sendAsync(new MessageSendParams(String(chat?.id), `@${teammate.name} go on`, null, null, [], [teammate.id]));
  }

  private static async askAsync(host: CoreHost, chat: Chat, teammate: Teammate): Promise<void> {
    await AccountOrdersTests.sendAsync(host, chat, teammate);
    await host.engine.waitForIdle();
  }

  private static accountsOf(host: CoreHost): string {
    return host.adapter.requests.map(t => t.provider?.label).join();
  }

  private static async inUseAsync(host: CoreHost): Promise<string | null> {
    const [order] = await host.engine.listAccountOrdersAsync();
    return (await host.providers.listAsync()).find(t => t.id === order?.inUse)?.label ?? null;
  }

  private static async stoppedAsync(host: CoreHost, chat: Chat): Promise<string> {
    const replies = await host.messages.listAsync(new MessageListParams(chat.id, null));
    const line = replies.flatMap(t => t.details).map(t => t.text).find(t => t.includes("Every Sustain entry is out")) ?? "";
    return ["Work", "Spare", "Third", "Server"].filter(t => line.includes(`${t} hasn't said when it resets`) || line.includes(`${t} can't reply now`)).join();
  }

  private static async movesAsync(host: CoreHost, chat: Chat): Promise<number> {
    const replies = await host.messages.listAsync(new MessageListParams(chat.id, null));
    return replies.flatMap(t => t.details).filter(t => t.kind === DetailKind.Note).length;
  }

  private static async shownAsync(host: CoreHost, chat: Chat): Promise<string> {
    const replies = (await host.messages.listAsync(new MessageListParams(chat.id, null))).filter(t => !Object.isNull(t.teammateId));
    const notes = replies.flatMap(t => t.details).filter(t => t.kind === DetailKind.Note && t.text.startsWith("All "));
    return [replies.map(t => t.status).join(), ...notes.map(t => t.text)].join("|");
  }
}
