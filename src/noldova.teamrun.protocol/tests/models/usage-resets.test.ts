/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { PlanUsage, UsageReset, UsageResetParams, UsageResets } from "@noldova/teamrun.protocol";

@TestClass
export class UsageResetsTests {
  private static readonly early: UsageReset = new UsageReset("early", "2026-12-25T00:00:00.000Z");
  private static readonly late: UsageReset = new UsageReset("late", "2026-12-30T00:00:00.000Z");
  private static readonly endless: UsageReset = new UsageReset("endless", null);
  private static readonly unending: UsageReset = new UsageReset("unending", null);

  @TestMethod
  public namesTheOneThatExpiresNextAndPutsThoseWithoutAnEndLast(): void {
    const resets = new UsageResets(5, [UsageResetsTests.endless, UsageResetsTests.late, UsageResetsTests.unending, UsageResetsTests.early]);

    Assert.areEqual("early,late,endless,unending", resets.known.map(t => t.id).join(","));
    Assert.areEqual("early", resets.next?.id);
    Assert.isNull(new UsageResets(2).next);
  }

  @TestMethod
  public leavesOutThoseThatHaveExpiredAndSaysNoneWhenAllHave(): void {
    const resets = new UsageResets(3, [UsageResetsTests.early, UsageResetsTests.late]);
    const at = (time: string): UsageResets | null => resets.leftAt(Date.parse(time));

    Assert.areEqual("3 early", `${at("2026-12-24T00:00:00.000Z")?.available} ${at("2026-12-24T00:00:00.000Z")?.next?.id}`);
    Assert.areEqual("2 late", `${at("2026-12-25T00:00:00.000Z")?.available} ${at("2026-12-25T00:00:00.000Z")?.next?.id}`);
    Assert.areEqual("1 undefined", `${at("2027-01-01T00:00:00.000Z")?.available} ${at("2027-01-01T00:00:00.000Z")?.next?.id}`);
    Assert.isNull(new UsageResets(1, [UsageResetsTests.early]).leftAt(Date.parse("2026-12-26T00:00:00.000Z")));
  }

  @TestMethod
  public roundTripsThroughJsonAloneAndInAPlanUse(): void {
    const resets = new UsageResets(2, [UsageResetsTests.early, UsageResetsTests.endless]);
    const usage = new PlanUsage("codex", "a1", [], "2026-12-23T00:00:00.000Z", null, false, null, null, resets);
    const { resets: written, ...older } = usage.toJson();
    const params = { kind: "codex", providerId: "a1", resetId: "early" };

    Assert.areEqual(JSON.stringify({ available: 2, known: [
      { id: "early", expiresAt: "2026-12-25T00:00:00.000Z", title: null, description: null }, { id: "endless", expiresAt: null, title: null, description: null }] }),
      JSON.stringify(UsageResets.fromJson(resets.toJson()).toJson()));
    Assert.areEqual(JSON.stringify(resets.toJson()), JSON.stringify(written));
    Assert.areEqual(JSON.stringify(usage.toJson()), JSON.stringify(PlanUsage.fromJson(usage.toJson()).toJson()));
    Assert.isNull(PlanUsage.fromJson(older).resets);
    Assert.areEqual(JSON.stringify(params), JSON.stringify(UsageResetParams.fromJson(params).toJson()));
    Assert.isNull(UsageResetParams.fromJson({ ...params, resetId: null }).resetId);
  }

  @TestMethod
  public keepsWhatTheProviderCallsOneAndCallsItAFullResetOtherwise(): void {
    const short = new UsageReset("short", null, "5-hour reset", "Resets your 5-hour limit.");
    const full = new UsageReset("full", null, "Full reset");
    const read = UsageResets.fromJson(new UsageResets(1, [short]).toJson()).next;

    Assert.areEqual("5-hour reset|5-hour reset|Resets your 5-hour limit.", [read?.kind, read?.title, read?.description].join("|"));
    Assert.areEqual("Full reset", UsageResetsTests.early.kind);
    Assert.isTrue(new UsageResets(2, [short, UsageResetsTests.early]).differ);
    Assert.isFalse(new UsageResets(3, [full, UsageResetsTests.early]).differ);
    Assert.isFalse(new UsageResets(2).differ);
  }

  @TestMethod
  public refusesACountItCannotHoldAndBlankNames(): void {
    for (const available of [0, -1, 1.5, Number.NaN])
      Assert.throws(() => new UsageResets(available), ArgumentException);
    Assert.throws(() => new UsageResets(1, [UsageResetsTests.early, UsageResetsTests.late]), ArgumentException);
    Assert.throws(() => new UsageReset(" ", null), ArgumentException);
    Assert.throws(() => new UsageReset("a", " "), ArgumentException);
    Assert.throws(() => new UsageReset("a", null, " "), ArgumentException);
    Assert.throws(() => new UsageReset("a", null, null, " "), ArgumentException);
    Assert.throws(() => new UsageResetParams(" ", "a1", null), ArgumentException);
    Assert.throws(() => new UsageResetParams("codex", " ", null), ArgumentException);
    Assert.throws(() => new UsageResetParams("codex", "a1", " "), ArgumentException);
    Assert.throws(() => UsageResets.fromJson({ available: "1", known: [] }), JsonException);
  }
}
