/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import type { CliCommandResult } from "@noldova/desktop.cli";
import { Failure, FailureCode } from "@noldova/desktop.protocol";
import { MethodFailureException } from "@noldova/desktop.runtime";
import { AuthStatus, PlanUsage, PlanWindow, PlanWindowName, Provider, ProviderKind, ProviderListModelsParams, ProviderModel, ProviderModelList,
  UsageReset, UsageResets }
  from "@noldova/teamrun.protocol";

import { RecordingCliContext } from "../fixtures/recording-cli-context.fixture.js";
import { SampleData } from "../fixtures/sample-data.fixture.js";

@TestClass
export class ProvidersCommandTests {
  private static readonly home: Provider = new Provider("a2", "claude", "Home", "/profiles/a2", AuthStatus.LoggedOut, null, null, null, null,
    SampleData.time);
  private static readonly models: ProviderModelList = new ProviderModelList([
    new ProviderModel("gpt-5", "GPT-5", "", ["low", "medium", "high"], true, null, null, "medium"),
    new ProviderModel("gpt-5-mini", "GPT-5 mini", "", null, false, null, null)], true);

  @TestMethod
  public async listsEachProvidersIdProviderLabelAndSignInWithHowMuchOfItsPlanIsUsedAndADisabledOneAsDisabled(): Promise<void> {
    const context = await ProvidersCommandTests.activateAsync();

    const result = await context.runAsync("teamrun.listProviders");

    Assert.areEqual(["a1  codex  Work  LoggedIn", "  plan: FiveHour 40% used, Weekly", "  model: gpt-5  GPT-5  efforts: low, medium, high  default",
      "  model: gpt-5-mini  GPT-5 mini  no efforts", "a2  claude  Home  LoggedOut", "  models: unread, as the provider didn't answer",
      "a3  codex  Old  Disabled", "a4  codex  New  LoggedIn", "  models: none listed yet"].join("\n"), result.text);
    Assert.areEqual("a1,a2,a4", context.payloadsOf("teamrun.providerModelCatalog").map(t => ProviderListModelsParams.fromJson(t).providerId).join());
  }

  @TestMethod
  public async namesTheLimitPoolOfEachOfAProvidersWindows(): Promise<void> {
    const context = await ProvidersCommandTests.activateAsync();
    const window = (pool: string, used: number): PlanWindow => new PlanWindow(PlanWindowName.FiveHour, used, null, null, null, false, null, pool);
    context.answer("teamrun.planUsageList", () => [window("gemini", 100), window("3p", 10)].map(t => new PlanUsage("codex", "a1", [t], SampleData.time).toJson()));

    const result = await context.runAsync("teamrun.listProviders");

    Assert.isTrue(result.text.includes("  plan: Gemini FiveHour 100% used, Claude and GPT FiveHour 10% used\n"), result.text);
  }

  @TestMethod
  public async saysAPoolsStopBeforeItsWindowsLastFigures(): Promise<void> {
    const context = await ProvidersCommandTests.activateAsync();
    const room = new PlanWindow(PlanWindowName.FiveHour, 20, null, null, null, false, null, "gemini");
    const until = "2026-10-22T05:00:00.000Z";
    context.answer("teamrun.planUsageList", () => [new PlanUsage("codex", "a1", [room], SampleData.time, null, true, null),
      new PlanUsage("codex", "a1", [], SampleData.time, null, true, until, "3p")].map(t => t.toJson()));

    const result = await context.runAsync("teamrun.listProviders");
    const rows = result.value as readonly JsonObject[];

    Assert.isTrue(result.text
      .includes(`  plan: Gemini used up, no reset time reported, Gemini FiveHour 20% used, Claude and GPT used up, resets ${until}\n`), result.text);
    Assert.areEqual(JSON.stringify([{ pool: "gemini", resetsAt: null }, { pool: "3p", resetsAt: until }]), JSON.stringify(rows[0]?.["planStops"]));
  }

  @TestMethod
  public async saysThatAWholeAccountIsUsedUpBeforeItsWindowsLastFigures(): Promise<void> {
    const context = await ProvidersCommandTests.activateAsync();
    const until = "2026-10-22T05:00:00.000Z";
    context.answer("teamrun.planUsageList", () =>
      [new PlanUsage("codex", "a1", [new PlanWindow(PlanWindowName.Weekly, 99, until)], SampleData.time, null, true, until).toJson()]);

    const result = await context.runAsync("teamrun.listProviders");

    Assert.isTrue(result.text.includes(`  plan: Weekly used up, resets ${until}, Weekly 99% used\n`), result.text);
  }

  @TestMethod
  @TestData(null, "FiveHour used up, resets 2026-10-22T05:00:00.000Z, FiveHour 97% used, Weekly 40% used")
  @TestData("gemini", "Gemini FiveHour used up, resets 2026-10-22T05:00:00.000Z, Gemini FiveHour 97% used, Gemini Weekly 40% used")
  public async namesTheWindowAStopIsForBelowAWholeWindowToo(pool: string | null, plan: string): Promise<void> {
    const context = await ProvidersCommandTests.activateAsync();
    const until = "2026-10-22T05:00:00.000Z";
    const windows = [new PlanWindow(PlanWindowName.FiveHour, 97, until, null, null, false, null, pool),
      new PlanWindow(PlanWindowName.Weekly, 40, "2026-10-26T05:00:00.000Z", null, null, false, null, pool)];
    context.answer("teamrun.planUsageList", () => [new PlanUsage("codex", "a1", windows, SampleData.time, null, true, until, pool).toJson()]);

    const result = await context.runAsync("teamrun.listProviders");

    Assert.isTrue(result.text.includes(`  plan: ${plan}\n`), result.text);
  }

  @TestMethod
  @TestData(true, "FiveHour used up, resets 2026-10-22T05:00:00.000Z, FiveHour 99% used when last read, Weekly 40% used")
  @TestData(false, "FiveHour used up, resets 2026-10-22T05:00:00.000Z, FiveHour 99% used when last read")
  public async namesTheRefusedWindowThatTheLastReadLeftOut(hasRead: boolean, plan: string): Promise<void> {
    const context = await ProvidersCommandTests.activateAsync();
    const until = "2026-10-22T05:00:00.000Z";
    const windows = hasRead ? [new PlanWindow(PlanWindowName.Weekly, 40, "2026-10-26T05:00:00.000Z")] : [];
    context.answer("teamrun.planUsageList", () => [new PlanUsage("codex", "a1", windows, SampleData.time, null, true, until, null, null,
      new PlanWindow(PlanWindowName.FiveHour, 99, until)).toJson()]);

    const result = await context.runAsync("teamrun.listProviders");

    Assert.isTrue(result.text.includes(`  plan: ${plan}\n`), result.text);
  }

  @TestMethod
  public async saysAStopOfAnAccountThatReportsNoWindowAtAll(): Promise<void> {
    const context = await ProvidersCommandTests.activateAsync();
    context.answer("teamrun.planUsageList", () => [new PlanUsage("codex", "a1", [], SampleData.time, null, true, null, "gemini").toJson()]);

    const result = await context.runAsync("teamrun.listProviders");

    Assert.isTrue(result.text.includes("  plan: Gemini used up, no reset time reported\n"), result.text);
  }

  @TestMethod
  public async saysHowManyResetsAnAccountHasAndWhenTheNextExpiresAndNothingOnceTheyHave(): Promise<void> {
    const context = await ProvidersCommandTests.activateAsync();
    const usage = (resets: UsageResets): JsonObject => new PlanUsage("codex", "a1", [], SampleData.time, null, false, null, null, resets).toJson();
    const next = "2999-12-25T00:00:00.000Z";
    const read = async (resets: UsageResets): Promise<CliCommandResult> => {
      context.answer("teamrun.planUsageList", () => [usage(resets)]);
      return context.runAsync("teamrun.listProviders");
    };

    const dated = await read(new UsageResets(3, [new UsageReset("r1", next, "5-hour reset"), new UsageReset("r2", null)]));
    const counted = await read(new UsageResets(1));
    const expired = await read(new UsageResets(1, [new UsageReset("r1", "2020-01-01T00:00:00.000Z")]));

    Assert.isTrue(dated.text.includes(`  free resets: 3 (5-hour reset, ends ${next}; Full reset)\n`), dated.text);
    Assert.areEqual(JSON.stringify({ available: 3, known: [{ id: "r1", expiresAt: next, title: "5-hour reset", description: null },
      { id: "r2", expiresAt: null, title: null, description: null }] }), JSON.stringify((dated.value as readonly JsonObject[])[0]?.["usageResets"]));
    Assert.isTrue(counted.text.includes("  free resets: 1\n"), counted.text);
    Assert.isFalse(expired.text.includes("free resets"), expired.text);
  }

  @TestMethod
  public async namesAWindowAloneWhenItsProvidersKindIsNotListed(): Promise<void> {
    const context = await ProvidersCommandTests.activateAsync();
    context.answer("teamrun.providerKindList", () => []);

    const result = await context.runAsync("teamrun.listProviders");

    Assert.isTrue(result.text.includes("  plan: FiveHour 40% used, Weekly\n"), result.text);
  }

  @TestMethod
  public async givesEachProvidersPlanWindowsInItsJsonLeavingOutWhatTheProviderDoesNotReport(): Promise<void> {
    const context = await ProvidersCommandTests.activateAsync();

    const rows = (await context.runAsync("teamrun.listProviders")).value as Record<string, JsonValue>[];

    Assert.areEqual(JSON.stringify({
      ...SampleData.provider.toJson(),
      planWindows: [{ name: "FiveHour", usedPercent: 40, unlimited: false }, { name: "Weekly", used: 2, allowance: 10, unlimited: false }],
      planStops: [],
      usageResets: null,
      models: ProvidersCommandTests.models.models.map(t => t.toJson())
    }), JSON.stringify(rows[0]));
    Assert.areEqual(JSON.stringify({ ...ProvidersCommandTests.home.toJson(), planWindows: [], planStops: [], usageResets: null, models: null }), JSON.stringify(rows[1]));
    Assert.areEqual("null,[]", [rows[2]?.["models"], rows[3]?.["models"]].map(t => JSON.stringify(t)).join());
  }

  private static async activateAsync(): Promise<RecordingCliContext> {
    const windows = [new PlanWindow(PlanWindowName.FiveHour, 40, null), new PlanWindow(PlanWindowName.Weekly, null, null, 2, 10)];
    const context = await RecordingCliContext.activateAsync();
    context.answer("teamrun.providerList", () => [SampleData.provider.toJson(), ProvidersCommandTests.home.toJson(),
      { ...SampleData.provider.toJson(), id: "a3", label: "Old", enabled: false }, { ...SampleData.provider.toJson(), id: "a4", label: "New" }])
      .answer("teamrun.providerModelCatalog", t => ProvidersCommandTests.catalogOf(ProviderListModelsParams.fromJson(t).providerId).toJson())
      .answer("teamrun.providerKindList", () => [new ProviderKind("claude", "Claude Code", true).toJson(), SampleData.pooledKind.toJson()])
      .answer("teamrun.planUsageList", () => [new PlanUsage("codex", "a1", windows, SampleData.time).toJson(),
        new PlanUsage("claude", "a1", [new PlanWindow(PlanWindowName.WeeklyOpus, 90, null)], SampleData.time).toJson()]);
    return context;
  }

  private static catalogOf(providerId: string | null): ProviderModelList {
    if (providerId === "a2")
      throw new MethodFailureException(new Failure(FailureCode.Conflict, "The provider couldn't list its models."));
    return providerId === "a1" ? ProvidersCommandTests.models : new ProviderModelList([], true);
  }
}
