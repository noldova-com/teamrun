/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { AccountLimits, LimitedAccount, RefusedWindow } from "@noldova/teamrun.core";
import { PlanUsage, PlanWindow, PlanWindowName } from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";

@TestClass
export class AccountLimitsTests {
  @TestMethod
  public async holdsALimitWithAResetUntilThatTimeEvenThroughALaterReadWithRoom(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const limits = new AccountLimits(host.context);
    await limits.recordAsync(new LimitedAccount("work"), new Date(1000).toISOString(), new Date(5000).toISOString());
    const later = AccountLimitsTests.usage("work", 2000, 40);

    Assert.areEqual("true,true,false", [await limits.isOutAsync(new LimitedAccount("work"), 4999, null), await limits.isOutAsync(new LimitedAccount("work"), 4999, later), await limits.isOutAsync(new LimitedAccount("work"), 5000, later)].join(","));
    Assert.isTrue(await new AccountLimits(host.context).isOutAsync(new LimitedAccount("work"), 4999, null));
  }

  @TestMethod
  public async holdsALimitWithoutAResetUntilAReadThatBeganAfterItShowsRoom(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const limits = new AccountLimits(host.context);
    await limits.recordAsync(new LimitedAccount("work"), new Date(1000).toISOString(), null);

    Assert.areEqual("true,true,true,false", [await limits.isOutAsync(new LimitedAccount("work"), 9000, null), await limits.isOutAsync(new LimitedAccount("work"), 9000, AccountLimitsTests.usage("work", 1000, 40)),
      await limits.isOutAsync(new LimitedAccount("work"), 9000, AccountLimitsTests.usage("work", 2000, 100)), await limits.isOutAsync(new LimitedAccount("work"), 9000, AccountLimitsTests.usage("work", 2000, 40))].join(","));
  }

  @TestMethod
  public async countsAnAccountWithoutALimitOutOnlyWhileItsPlanIsUsedUpAndKeepsOnlyTheLatestLimit(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const limits = new AccountLimits(host.context);

    Assert.areEqual("false,false,true", [await limits.isOutAsync(new LimitedAccount("spare"), 0, null), await limits.isOutAsync(new LimitedAccount("spare"), 0, AccountLimitsTests.usage("spare", 0, 40)),
      await limits.isOutAsync(new LimitedAccount("spare"), 0, AccountLimitsTests.usage("spare", 0, 100))].join(","));
    await limits.recordAsync(new LimitedAccount("spare"), new Date(1000).toISOString(), null);
    await limits.recordAsync(new LimitedAccount("spare"), new Date(2000).toISOString(), new Date(3000).toISOString());
    Assert.areEqual("true,false", [await limits.isOutAsync(new LimitedAccount("spare"), 2999, AccountLimitsTests.usage("spare", 1500, 40)), await limits.isOutAsync(new LimitedAccount("spare"), 3000, null)].join(","));
  }

  @TestMethod
  public async readsTheResetOfAKeptLimitAndNoneWithoutOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const limits = new AccountLimits(host.context);
    await limits.recordAsync(new LimitedAccount("work"), new Date(1000).toISOString(), new Date(5000).toISOString());
    await limits.recordAsync(new LimitedAccount("spare"), new Date(1000).toISOString(), null);

    Assert.areEqual([new Date(5000).toISOString(), "null", "null"].join(","), [await limits.resetOfAsync(new LimitedAccount("work")), await limits.resetOfAsync(new LimitedAccount("spare")), await limits.resetOfAsync(new LimitedAccount("none"))].map(t => String(t)).join(","));
  }

  @TestMethod
  public async keepsTheLimitOfOnePoolApartFromTheOtherPoolsAndTheWholeAccounts(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const limits = new AccountLimits(host.context);
    const gemini = new LimitedAccount("work", "gemini");
    const others = new LimitedAccount("work", "3p");
    await limits.recordAsync(gemini, new Date(1000).toISOString(), new Date(5000).toISOString());

    Assert.areEqual("true,false,false", [await limits.isOutAsync(gemini, 4999, null), await limits.isOutAsync(others, 4999, null),
      await limits.isOutAsync(new LimitedAccount("work"), 4999, null)].join(","));
    Assert.areEqual(new Date(5000).toISOString(), await limits.resetOfAsync(gemini));
    Assert.isNull(await limits.resetOfAsync(others));
    Assert.isFalse(await limits.isOutAsync(gemini, 5000, null));
  }

  @TestMethod
  public async keepsTheWindowAnAccountWasRefusedForAndReplacesItWithTheNextLimit(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const limits = new AccountLimits(host.context);
    const [work, spare] = [new LimitedAccount("work"), new LimitedAccount("spare")];
    await limits.recordAsync(work, new Date(1000).toISOString(), new Date(5000).toISOString(), new RefusedWindow(PlanWindowName.FiveHour, 97));
    await limits.recordAsync(spare, new Date(1000).toISOString(), null, new RefusedWindow(PlanWindowName.Weekly, 60));

    const kept = await limits.listStopsAsync();
    await limits.recordAsync(work, new Date(2000).toISOString(), new Date(9000).toISOString());
    const replaced = await limits.listStopsAsync();

    Assert.areEqual("spare Weekly 60,work FiveHour 97",
      [...kept].map(([account, stop]) => `${account.key} ${stop.refused?.name} ${stop.refused?.percent}`).join());
    Assert.areEqual("Weekly,-", [...replaced.values()].map(t => t.refused?.name ?? "-").join());
  }

  @TestMethod
  public async readsALimitForAWindowItDoesNotKnowAsOneWithoutItsWindow(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const limits = new AccountLimits(host.context);
    const refused = new RefusedWindow(PlanWindowName.FiveHour, 97);
    await limits.recordAsync(new LimitedAccount("work"), new Date(1000).toISOString(), new Date(5000).toISOString(), refused);
    await host.context.database.connection.executeAsync(new SqlQuery("UPDATE accountLimits SET refusedWindow = 'Other'", []));

    Assert.areEqual(`${new Date(5000).toISOString()} null`,
      [...(await limits.listStopsAsync()).values()].map(t => `${t.resetsAt} ${t.refused}`).join());
  }

  private static usage(providerId: string, readAt: number, usedPercent: number): PlanUsage {
    return new PlanUsage("fake", providerId, [new PlanWindow(PlanWindowName.FiveHour, usedPercent, null)], new Date(readAt).toISOString(), null, usedPercent >= 100);
  }
}
