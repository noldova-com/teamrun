/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { AuthStatus, MethodName, Provider, ProviderModel, TeammateFallback } from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import { PartReads } from "../fixtures/part-reads.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { SelectChoice } from "../fixtures/select-choice.fixture";
import { SustainSettingsPart } from "../fixtures/sustain-settings-part.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { Resources } from "../../src/resources";

describe("the sustain page's docs shot of a saved entry that can be changed in place", () => {
  let part: SustainSettingsPart;

  afterEach(() => {
    part.release();
    AppearanceFixture.reset();
  });

  it("shows the entry in use with its new model and effort in their fields, still marked, in light and dark", async () => {
    part = await SustainSettingsPart.createAsync(true, t => t
      .answer(MethodName.ProviderList, () => [["a1", "Monday"], ["a5", "Tuesday"], ["a6", "Wednesday"]]
        .map(([id, label]) => new Provider(String(id), "claude", String(label), `/profiles/${id}`,
          AuthStatus.LoggedIn, null, null, null, null, SampleData.timestamp).toJson()))
      .answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([
        new ProviderModel("opus", "Opus 5.6", "", ["medium", "high"], true, null, true, "high"),
        new ProviderModel("sonnet", "Sonnet 5.6", "", ["medium", "high"], false, null, true, "medium")])));
    part.root.style.display = "block";
    part.root.style.backgroundColor = "var(--nol-panel)";
    part.one(".nol-test-projected").remove();
    part.host.model.set("opus");
    part.host.effort.set("high");
    part.host.worksOn.set(new TeammateFallback("a5", "opus", "high"));
    part.host.fallbacks.set([new TeammateFallback("a5", "opus", "high"), new TeammateFallback("a6", "opus", "high")]);
    await part.turnOnAsync();

    await SelectChoice.chooseAsync(part.choice(1, ".nol-teamrun-fallback-model"), "Sonnet 5.6");
    await Wait.until(() => expect(part.host.fallbacks()[0]?.model).toBe("sonnet"));
    await SelectChoice.chooseAsync(part.choice(1, ".nol-teamrun-fallback-effort"), "Medium");
    await Wait.until(() => expect(part.host.fallbacks()[0]?.effort).toBe("medium"));

    expect(PartReads.text(part.rows[1] ?? part.root, ".nol-teamrun-fallback-way")).toContain(Resources.sustainInUse);
    await DocsShot.takeAsync("sustain-edit-entry", part.root);
  });
});
