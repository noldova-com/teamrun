/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import type { JsonValue } from "@noldova/context.json";
import { Failure, FailureCode } from "@noldova/desktop.protocol";
import { MethodFailureException } from "@noldova/desktop.runtime";
import { AuthStatus, PlanUsage, PlanWindow, PlanWindowName, Provider, ProviderListModelsParams, ProviderModel, ProviderModelList }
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
  public async givesEachProvidersPlanWindowsInItsJsonLeavingOutWhatTheProviderDoesNotReport(): Promise<void> {
    const context = await ProvidersCommandTests.activateAsync();

    const rows = (await context.runAsync("teamrun.listProviders")).value as Record<string, JsonValue>[];

    Assert.areEqual(JSON.stringify({
      ...SampleData.provider.toJson(),
      planWindows: [{ name: "FiveHour", usedPercent: 40, unlimited: false }, { name: "Weekly", used: 2, allowance: 10, unlimited: false }],
      models: ProvidersCommandTests.models.models.map(t => t.toJson())
    }), JSON.stringify(rows[0]));
    Assert.areEqual(JSON.stringify({ ...ProvidersCommandTests.home.toJson(), planWindows: [], models: null }), JSON.stringify(rows[1]));
    Assert.areEqual("null,[]", [rows[2]?.["models"], rows[3]?.["models"]].map(t => JSON.stringify(t)).join());
  }

  private static async activateAsync(): Promise<RecordingCliContext> {
    const windows = [new PlanWindow(PlanWindowName.FiveHour, 40, null), new PlanWindow(PlanWindowName.Weekly, null, null, 2, 10)];
    const context = await RecordingCliContext.activateAsync();
    context.answer("teamrun.providerList", () => [SampleData.provider.toJson(), ProvidersCommandTests.home.toJson(),
      { ...SampleData.provider.toJson(), id: "a3", label: "Old", enabled: false }, { ...SampleData.provider.toJson(), id: "a4", label: "New" }])
      .answer("teamrun.providerModelCatalog", t => ProvidersCommandTests.catalogOf(ProviderListModelsParams.fromJson(t).providerId).toJson())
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
