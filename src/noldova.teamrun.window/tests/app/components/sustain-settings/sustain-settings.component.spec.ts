/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AuthStatus, MethodName, Provider, ProviderKind, ProviderModel, TeammateFallback } from "@noldova/teamrun.protocol";

import { ProviderChoice } from "../../../../src/app/models/provider-choice";
import { Resources } from "../../../../src/resources";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import { FirstLine } from "../../../fixtures/first-line.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { PointedRow } from "../../../fixtures/pointed-row.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SustainSettingsPart } from "../../../fixtures/sustain-settings-part.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("SustainSettingsComponent", () => {
  let part: SustainSettingsPart;

  afterEach(() => part.release());

  it("is a group named by its heading, with its switch off and no fallback order until it is on", async () => {
    part = await SustainSettingsPart.createAsync();
    const section = part.one(".nol-teamrun-sustain");

    const projected = part.one(".nol-test-projected").getBoundingClientRect();
    const box = section.getBoundingClientRect();

    expect([section.getAttribute("aria-labelledby"), part.text(".nol-teamrun-sustain-heading"), section.getAttribute("aria-describedby"),
      part.switch.checked, part.root.querySelector(".nol-teamrun-fallbacks, .nol-teamrun-sustain-hint, .nol-teamrun-sustain-refusal, .nol-teamrun-sustain-reason"),
      part.text(".nol-test-projected"), projected.top >= box.top && projected.bottom <= box.bottom])
      .toEqual(["nol-teamrun-sustain-heading", Resources.sustainGroupLabel, null, false, null, "Extra", true]);
  });

  it("puts the switch before its label on one row, and turns on from the label", async () => {
    part = await SustainSettingsPart.createAsync();
    const toggle = part.one("nol-switch.nol-teamrun-sustain-switch").getBoundingClientRect();
    const label = part.one(".nol-teamrun-sustain-label").getBoundingClientRect();
    const order = [toggle.right <= label.left, label.top < toggle.bottom && toggle.top < label.bottom];

    part.one(".nol-teamrun-sustain-label").click();
    await Wait.until(() => expect(part.rows).toHaveLength(1));

    expect([order, part.host.sustain(), part.text(".nol-teamrun-sustain-hint")]).toEqual([[true, true], true, Resources.sustainHint]);
  });

  it("moves, hides and covers nothing in a row under the pointer", async () => {
    PointedRow.applyLook();
    part = await SustainSettingsPart.createAsync();
    part.switch.click();
    await Wait.until(() => expect(part.rows).toHaveLength(1));

    for (const row of part.rows)
      expect(await PointedRow.changesAsync(row)).toEqual([]);
  });

  it("turns on from its switch, and off again from its label", async () => {
    part = await SustainSettingsPart.createAsync();

    part.switch.click();
    await Wait.until(() => expect([part.host.sustain(), part.rows.length]).toEqual([true, 1]));
    part.one(".nol-teamrun-sustain-label").click();

    await Wait.until(() => expect([part.host.sustain(), part.switch.checked, part.root.querySelector(".nol-teamrun-fallbacks")]).toEqual([false, false, null]));
  });

  it("lists the teammate's own choice first, then adds another provider that reads its limits, moving there in a new session", async () => {
    part = await SustainSettingsPart.createAsync();
    await part.turnOnAsync();
    const own = PartReads.texts(part.one(".nol-teamrun-fallback-own"), ".nol-teamrun-fallback-line");
    FirstLine.expectShared(part.one(".nol-teamrun-fallback-own"), ".nol-teamrun-fallback-line",
      ["td", ".nol-teamrun-fallback-model-stack .nol-teamrun-fallback-line"]);

    await part.addAsync(1);

    const personal = ProviderChoice.ofProvider(Required.of(part.host.store.providers().find(t => t.id === "a5")), part.host.store.kinds()).fullLabel;

    expect([own[0]?.includes("Work"), own[1], part.host.fallbacks().map(t => t.providerId), part.text(".nol-teamrun-fallback-way"),
      part.rows.map(t => t.querySelector("td")?.textContent?.trim()), part.button(1, ".nol-teamrun-fallback-remove").getAttribute("aria-label"),
      part.choice(1, ".nol-teamrun-fallback-connection").getAttribute("aria-label")])
      .toEqual([true, Resources.sustainOwnChoiceWay, ["a5"], Resources.sustainNewSessionWay, ["1", "2"], Resources.formatRemove(Resources.formatSustainEntry(2, personal)),
        `${Resources.formatFallbackField(2, Resources.connectionColumn)}, ${personal}`]);
  });

  it("marks the entry in use, the own one after its model changed too, and none when the teammate works on none", async () => {
    part = await SustainSettingsPart.createAsync();
    await part.turnOnAsync();
    part.host.fallbacks.set([new TeammateFallback("a5"), new TeammateFallback("a1", "gpt-5-mini")]);
    const marked = (): readonly number[] => part.rows.flatMap((t, index) => t.textContent?.includes(Resources.sustainInUse) ? [index] : []);
    await Wait.until(() => expect(part.rows).toHaveLength(3));
    const shown: (readonly number[])[] = [marked()];
    for (const [entry, index] of [[new TeammateFallback("a5"), 1], [new TeammateFallback("a1", "gpt-5-mini"), 2], [new TeammateFallback("a1", "older"), 0]] as const) {
      part.host.worksOn.set(entry);
      await Wait.until(() => expect(marked()).toEqual([index]));
      shown.push(marked());
    }
    part.host.worksOn.set(null);
    await Wait.until(() => expect(marked()).toEqual([]));

    expect(shown).toEqual([[], [1], [2], [0]]);
  });

  it("keeps the mark on the only entry of the account in use once its model is changed, and on none of several", async () => {
    part = await SustainSettingsPart.createAsync();
    part.host.worksOn.set(new TeammateFallback("a5"));
    part.host.fallbacks.set([new TeammateFallback("a1", "gpt-5-mini"), new TeammateFallback("a5")]);
    await part.turnOnAsync();
    const marked = (): readonly number[] => part.rows.flatMap((t, index) => t.textContent?.includes(Resources.sustainInUse) ? [index] : []);
    const before = marked();

    await part.chooseAsync(2, ".nol-teamrun-fallback-model", "gpt-5-mini");
    await Wait.until(() => expect(part.host.fallbacks().map(t => [t.providerId, t.model])).toEqual([["a1", "gpt-5-mini"], ["a5", "gpt-5-mini"]]));
    await Wait.until(() => expect(marked()).toEqual([2]));
    part.host.fallbacks.set([new TeammateFallback("a5", "gpt-5"), new TeammateFallback("a5", "gpt-5-mini")]);
    await Wait.until(() => expect(marked()).toEqual([]));

    expect(before).toEqual([2]);
  });

  it("keeps the mark on the edited one of several entries of the account in use, also once moved, and on the one left once that is removed", async () => {
    part = await SustainSettingsPart.createAsync();
    const saved = [new TeammateFallback("a5", "gpt-5"), new TeammateFallback("a5", "gpt-5", "high")];
    part.host.worksOn.set(new TeammateFallback("a5", "gpt-5", "high"));
    part.host.fallbacks.set(saved);
    await part.turnOnAsync();
    const marked = (): readonly number[] => part.rows.flatMap((t, index) => t.textContent?.includes(Resources.sustainInUse) ? [index] : []);
    const before = marked();

    await part.chooseAsync(2, ".nol-teamrun-fallback-model", "gpt-5-mini");
    await part.chooseAsync(1, ".nol-teamrun-fallback-model", "gpt-5-mini");
    await Wait.until(() => expect(part.host.fallbacks().map(t => t.model)).toEqual(["gpt-5-mini", "gpt-5-mini"]));
    const edited = [marked(), part.host.fallbacks().map(t => part.host.origins().get(t))];
    part.button(2, ".nol-teamrun-fallback-up").click();
    await Wait.until(() => expect(marked()).toEqual([1]));
    part.button(1, ".nol-teamrun-fallback-remove").click();
    await Wait.until(() => expect(part.rows).toHaveLength(2));

    expect([before, edited, marked()]).toEqual([[2], [[2], saved], [1]]);
  });

  it("shows the teammate's own model by its catalog name with its effort, or by its id when the catalog doesn't list it", async () => {
    part = await SustainSettingsPart.createAsync(true, t => t.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([
      new ProviderModel("gpt-5", "GPT-5", "Fixture", ["medium", "high"], true, null, true),
      new ProviderModel("gpt-5-mini", "GPT-5 Mini", "Fixture", ["medium", "high"], false, null, true)])));
    part.host.model.set("gpt-5-mini");
    part.host.effort.set("high");
    await part.turnOnAsync();
    await Wait.until(() => expect(PartReads.texts(part.one(".nol-teamrun-fallback-own"), ".nol-teamrun-fallback-model-stack .nol-teamrun-fallback-line"))
      .toEqual(["GPT-5 Mini", Resources.formatEffort("high")]));

    part.host.model.set("old-model");

    await Wait.until(() => expect(PartReads.text(part.one(".nol-teamrun-fallback-own"), ".nol-teamrun-fallback-model-stack .nol-teamrun-fallback-line")).toBe("old-model"));
  });

  it("shows an entry saved under a name that can move as the exact model, and keeps the others", async () => {
    part = await SustainSettingsPart.createAsync(true, t => t.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([
      new ProviderModel("gpt-5", "GPT-5", "Fixture", ["high"], true, null, true),
      new ProviderModel("opus-5", "Opus 5", "Fixture", ["high"], false, null, true, null, {}, [], null, null, null, null, {}, ["opus"])])));
    part.host.fallbacks.set([new TeammateFallback("a5", "opus", "high"), new TeammateFallback("a5", "gpt-5")]);
    await part.turnOnAsync();

    await Wait.until(() => expect(PartReads.text(Required.of(part.rows[1]), ".nol-teamrun-fallback-model-stack .nol-select-value")).toBe("Opus 5"));

    expect(part.host.fallbacks().map(t => [t.model, t.effort])).toEqual([["opus-5", "high"], ["gpt-5", null]]);
  });

  it("names the kind's default model for the teammate's own choice when the kind has one", async () => {
    part = await SustainSettingsPart.createAsync(true, t => t.answer(MethodName.ProviderKindList, () => [
      SustainSettingsPart.reporting(SampleData.codex, true, true, "Kind default").toJson(), SustainSettingsPart.reporting(SampleData.claude).toJson()]));

    await part.turnOnAsync();

    expect(PartReads.text(part.one(".nol-teamrun-fallback-own"), ".nol-teamrun-fallback-model-stack .nol-teamrun-fallback-line")).toBe("Kind default");
  });

  it("turns on for a provider that is gone, with no reason and its own choice named unavailable", async () => {
    part = await SustainSettingsPart.createAsync();
    part.host.providerId.set("gone");

    part.one(".nol-teamrun-sustain-label").click();
    await Wait.until(() => expect(part.text(".nol-teamrun-fallback-own .nol-teamrun-fallback-line")).toBe(Resources.unavailableTeammateLabel));

    expect([part.host.sustain(), part.rows.length, part.root.querySelector(".nol-teamrun-sustain-reason"), part.one(".nol-teamrun-sustain").getAttribute("aria-describedby")])
      .toEqual([true, 1, null, null]);
  });

  it("hides the order but keeps its refusal while the provider can't read its limits, even with sustain on", async () => {
    part = await SustainSettingsPart.createAsync();
    await part.turnOnAsync();
    part.host.refusal.set("Turn off sustain first.");
    part.host.providerId.set("g1");
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-fallbacks")).toBeNull());
    const refusal = part.one(".nol-teamrun-sustain-refusal").getBoundingClientRect();
    const reason = part.one(".nol-teamrun-sustain-reason").getBoundingClientRect();

    expect([part.host.sustain(), part.text(".nol-teamrun-sustain-refusal"), part.root.querySelector(".nol-teamrun-sustain-hint, .nol-teamrun-resets-soonest"),
      refusal.bottom <= reason.top]).toEqual([true, "Turn off sustain first.", null, true]);
  });

  it("moves an entry up and removes one", async () => {
    part = await SustainSettingsPart.createAsync();
    await part.turnOnAsync();
    await part.addAsync(1);
    await part.addAsync(2);
    const added = part.host.fallbacks().map(t => [t.providerId, t.model]);

    PartReads.buttonOf(part.rows[2]?.querySelector(".nol-teamrun-fallback-up")).click();
    await Wait.until(() => expect(part.host.fallbacks().map(t => [t.providerId, t.model])).toEqual([added[1], added[0]]));
    PartReads.buttonOf(part.rows[1]?.querySelector(".nol-teamrun-fallback-remove")).click();
    await Wait.until(() => expect(part.rows).toHaveLength(2));

    expect(part.host.fallbacks().map(t => [t.providerId, t.model])).toEqual([added[0]]);
  });

  it("can't turn on for a provider whose limits it can't read, and says why", async () => {
    part = await SustainSettingsPart.createAsync();
    part.host.providerId.set("g1");
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-sustain-reason")).not.toBeNull());

    expect([part.switch.getAttribute("aria-disabled"), part.text(".nol-teamrun-sustain-reason"), part.one(".nol-teamrun-sustain").getAttribute("aria-describedby"),
      part.one(".nol-teamrun-sustain-reason").id]).toEqual(["true", Resources.formatSustainUnavailable("Grok CLI"), Resources.sustainReasonId, Resources.sustainReasonId]);
  });

  it("can't turn on for a provider on a model server, and lists none as an entry", async () => {
    part = await SustainSettingsPart.createAsync();
    part.host.providerId.set("s1");
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-sustain-reason")).not.toBeNull());

    expect([part.switch.getAttribute("aria-disabled"), part.text(".nol-teamrun-sustain-reason")])
      .toEqual(["true", Resources.formatSustainUnavailable("Ollama")]);
  });

  it("holds every control while disabled and shows a refusal under the order", async () => {
    part = await SustainSettingsPart.createAsync();
    await part.turnOnAsync();
    await part.addAsync(1);
    await part.addAsync(2);
    const before = part.heldControls();
    part.host.disabled.set(true);
    part.host.refusal.set("Turn off sustain first.");
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-sustain-refusal")).not.toBeNull());

    expect([before, part.heldControls(), part.text(".nol-teamrun-sustain-refusal"),
      part.one(".nol-teamrun-fallbacks").getBoundingClientRect().bottom <= part.one(".nol-teamrun-sustain-refusal").getBoundingClientRect().top])
      .toEqual([new Array<boolean>(13).fill(false), new Array<boolean>(13).fill(true), "Turn off sustain first.", true]);
  });

  it("holds Up on the first entry and Down on the last", async () => {
    part = await SustainSettingsPart.createAsync();
    part.host.fallbacks.set([new TeammateFallback("a5"), new TeammateFallback("a5", "gpt-5-mini")]);
    await part.turnOnAsync();

    expect([1, 2].map(t => [part.button(t, ".nol-teamrun-fallback-up").disabled, part.button(t, ".nol-teamrun-fallback-down").disabled]))
      .toEqual([[true, false], [false, true]]);
  });

  it("doesn't turn on from the label while disabled", async () => {
    part = await SustainSettingsPart.createAsync();
    part.host.disabled.set(true);
    await Wait.until(() => expect(part.one(".nol-teamrun-sustain-label").classList.contains("nol-teamrun-sustain-label-off")).toBe(true));

    part.one(".nol-teamrun-sustain-label").click();
    part.host.disabled.set(false);
    await Wait.until(() => expect(part.one(".nol-teamrun-sustain-label").classList.contains("nol-teamrun-sustain-label-off")).toBe(false));
    part.one(".nol-teamrun-sustain-label").click();

    await Wait.until(() => expect([part.host.sustain(), part.rows.length]).toEqual([true, 1]));
  });

  it("doesn't turn on from the label for a provider whose limits it can't read", async () => {
    part = await SustainSettingsPart.createAsync();
    part.host.providerId.set("g1");
    await Wait.until(() => expect(part.one(".nol-teamrun-sustain-label").classList.contains("nol-teamrun-sustain-label-off")).toBe(true));

    part.one(".nol-teamrun-sustain-label").click();
    part.host.providerId.set("a1");
    await Wait.until(() => expect(part.one(".nol-teamrun-sustain-label").classList.contains("nol-teamrun-sustain-label-off")).toBe(false));
    part.one(".nol-teamrun-sustain-label").click();

    await Wait.until(() => expect([part.host.sustain(), part.rows.length]).toEqual([true, 1]));
  });

  it("keeps the same session when the next provider is of the same kind and checks its sessions", async () => {
    part = await SustainSettingsPart.createAsync();
    part.host.fallbacks.set([new TeammateFallback("a5"), new TeammateFallback("a5", "gpt-5-mini")]);

    await part.turnOnAsync();

    expect(PartReads.texts(part.root, ".nol-teamrun-fallback-way")).toEqual([Resources.sustainNewSessionWay, Resources.sustainSameSessionWay]);
  });

  it("says the same session is unchecked when the provider's kind doesn't check its sessions", async () => {
    part = await SustainSettingsPart.createAsync(false);
    part.host.fallbacks.set([new TeammateFallback("a5"), new TeammateFallback("a5", "gpt-5-mini")]);

    await part.turnOnAsync();

    expect(PartReads.texts(part.root, ".nol-teamrun-fallback-way")).toEqual([Resources.sustainNewSessionWay, Resources.sustainSameSessionUncheckedWay]);
  });

  it("starts a new session when the next provider's kind doesn't carry sessions", async () => {
    part = await SustainSettingsPart.createAsync(true, t => t.answer(MethodName.ProviderKindList, () => [SustainSettingsPart.reporting(SampleData.codex).toJson(),
      SustainSettingsPart.reporting(SampleData.claude, true, false).toJson(), new ProviderKind("grok", "Grok CLI", true).toJson()]));
    part.host.fallbacks.set([new TeammateFallback("a5"), new TeammateFallback("a5", "gpt-5-mini")]);

    await part.turnOnAsync();

    expect(PartReads.texts(part.root, ".nol-teamrun-fallback-way")).toEqual([Resources.sustainNewSessionWay, Resources.sustainNewSessionWay]);
  });

  it("starts a new session after a provider that is gone, even before another gone one", async () => {
    part = await SustainSettingsPart.createAsync();
    part.host.fallbacks.set([new TeammateFallback("gone"), new TeammateFallback("missing")]);

    await part.turnOnAsync();

    expect(PartReads.texts(part.root, ".nol-teamrun-fallback-way")).toEqual([Resources.sustainNewSessionWay, Resources.sustainNewSessionWay]);
  });

  it("shows a saved model and effort the catalog doesn't list as unlisted", async () => {
    part = await SustainSettingsPart.createAsync();
    part.host.fallbacks.set([new TeammateFallback("a5", "old-model", "turbo"), new TeammateFallback("a5", "gpt-5-mini", "high")]);

    await part.turnOnAsync();

    await Wait.until(() => expect(part.rows.slice(1).map(t => PartReads.texts(t, ".nol-teamrun-fallback-model-stack .nol-select-value")))
      .toEqual([[Resources.formatUnlisted("old-model"), Resources.formatUnlisted(Resources.formatEffort("turbo"))], ["gpt-5-mini", Resources.formatEffort("high")]]));
  });

  it("names a saved provider that is gone or can't read its limits as unavailable", async () => {
    part = await SustainSettingsPart.createAsync();
    part.host.fallbacks.set([new TeammateFallback("gone"), new TeammateFallback("g1"), new TeammateFallback("a5")]);
    const personal = ProviderChoice.ofProvider(Required.of(part.host.store.providers().find(t => t.id === "a5")), part.host.store.kinds()).fullLabel;

    await part.turnOnAsync();

    expect([part.rows.slice(1).map(t => PartReads.text(t, ".nol-teamrun-fallback-line")),
      PartReads.text(PartReads.elementOf(part.rows[1]), ".nol-teamrun-fallback-model-stack .nol-teamrun-fallback-line")])
      .toEqual([[Resources.unavailableTeammateLabel, Resources.unavailableTeammateLabel, personal], Resources.providerDefaultModel]);
  });

  it("offers the kinds that can't read their limits as a held group under the providers", async () => {
    part = await SustainSettingsPart.createAsync();
    await part.turnOnAsync();
    await part.addAsync(1);
    const choice = part.choice(1, ".nol-teamrun-fallback-connection");

    await part.openAsync(choice);
    const shown = [PartReads.texts(document, ".nol-select-group-label"), PartReads.texts(document, ".nol-select-option[aria-disabled='true']")];
    await part.closeAsync(choice);

    expect(shown).toEqual([[Resources.sustainUnreadKindsGroup], ["Grok CLI"]]);
  });

  it("offers the providers that read their limits by their kind's name and then their own, one named as its kind included", async () => {
    part = await SustainSettingsPart.createAsync(true, t => t.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(),
      new Provider("a5", "claude", "Personal", "D:\\profiles\\personal", AuthStatus.LoggedIn, null, null, null, null, SampleData.timestamp).toJson(),
      new Provider("a6", "claude", "Claude Code", "D:\\profiles\\claude", AuthStatus.LoggedIn, null, null, null, null, SampleData.timestamp).toJson(),
      new Provider("a7", "claude", "Alpha", "D:\\profiles\\alpha", AuthStatus.LoggedIn, null, null, null, null, SampleData.timestamp).toJson()]));
    await part.turnOnAsync();
    await part.addAsync(1);
    const choice = part.choice(1, ".nol-teamrun-fallback-connection");
    const labels = ["a7", "a6", "a5", "a1"]
      .map(id => ProviderChoice.ofProvider(Required.of(part.host.store.providers().find(t => t.id === id)), part.host.store.kinds()).fullLabel);

    await part.openAsync(choice);
    const shown = PartReads.texts(document, ".nol-select-option:not([aria-disabled='true'])");
    await part.closeAsync(choice);

    expect([shown, labels[1]?.startsWith("Claude Code · Claude Code")]).toEqual([labels, false]);
  });

  it("offers no held group when every kind reads its limits", async () => {
    part = await SustainSettingsPart.createAsync(true, t => t.answer(MethodName.ProviderKindList, () => [SustainSettingsPart.reporting(SampleData.codex).toJson(),
      SustainSettingsPart.reporting(SampleData.claude).toJson()]));
    await part.turnOnAsync();
    await part.addAsync(1);
    const choice = part.choice(1, ".nol-teamrun-fallback-connection");

    await part.openAsync(choice);
    const shown = [document.querySelectorAll(".nol-select-group-label").length, document.querySelectorAll(".nol-select-option").length];
    await part.closeAsync(choice);

    expect(shown).toEqual([0, 2]);
  });

  it("offers a turned-off provider only with its default model, since it reads no catalog for it", async () => {
    part = await SustainSettingsPart.createAsync(true, t => t.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(),
      new Provider("a5", "claude", "Personal", "D:\\profiles\\personal", AuthStatus.LoggedIn, null, null, null, null, SampleData.timestamp).toJson(),
      new Provider("d1", "claude", "Off", "D:\\profiles\\off", AuthStatus.LoggedIn, null, null, null, null, SampleData.timestamp, false).toJson()]));
    await part.turnOnAsync();

    await part.addAsync(1);
    await part.addAsync(2);
    await part.addAsync(3);
    await part.addAsync(4);
    await Wait.until(() => expect(part.add.disabled).toBe(true));

    expect(part.host.fallbacks().map(t => [t.providerId, t.model ?? ""].join("/")).sort()).toEqual(["a1/gpt-5-mini", "a5/", "a5/gpt-5-mini", "d1/"]);
  });

  it("holds Add once every provider and model that reads its limits is in the order", async () => {
    part = await SustainSettingsPart.createAsync();
    await part.turnOnAsync();

    await part.addAsync(1);
    await part.addAsync(2);
    await part.addAsync(3);
    await Wait.until(() => expect(part.add.disabled).toBe(true));

    expect(part.host.fallbacks().map(t => [t.providerId, t.model ?? ""].join("/")).sort()).toEqual(["a1/gpt-5-mini", "a5/", "a5/gpt-5-mini"]);
  });

  it("changes an added entry's provider, starting it on that provider's default model and effort", async () => {
    part = await SustainSettingsPart.createAsync();
    await part.turnOnAsync();
    await part.addAsync(1);
    const work = ProviderChoice.ofProvider(SampleData.provider, part.host.store.kinds()).fullLabel;
    await Wait.until(() => expect(part.text(".nol-teamrun-fallback-model .nol-select-value")).toBe(Resources.formatDefaultModel("gpt-5")));
    await part.chooseAsync(1, ".nol-teamrun-fallback-model", "gpt-5-mini");
    await part.chooseAsync(1, ".nol-teamrun-fallback-effort", Resources.formatEffort("high"));
    await Wait.until(() => expect(part.host.fallbacks().map(t => [t.providerId, t.model, t.effort])).toEqual([["a5", "gpt-5-mini", "high"]]));

    await part.chooseAsync(1, ".nol-teamrun-fallback-connection", work);
    await Wait.until(() => expect(part.host.fallbacks().map(t => [t.providerId, t.model, t.effort])).toEqual([["a1", null, null]]));

    expect(part.text(".nol-teamrun-fallback-connection .nol-select-value")).toBe(work);
  });

  it("changes only the chosen entry's effort, and back to the model's default", async () => {
    part = await SustainSettingsPart.createAsync();
    await part.turnOnAsync();
    await part.addAsync(1);
    await part.addAsync(2);
    await Wait.until(() => expect(PartReads.text(PartReads.elementOf(part.rows[2]), ".nol-teamrun-fallback-model .nol-select-value")).toBe("gpt-5-mini"));

    await part.chooseAsync(2, ".nol-teamrun-fallback-effort", Resources.formatEffort("high"));
    await Wait.until(() => expect(part.host.fallbacks().map(t => [t.providerId, t.model, t.effort])).toEqual([["a5", null, null], ["a5", "gpt-5-mini", "high"]]));
    const shown = PartReads.text(PartReads.elementOf(part.rows[2]), ".nol-teamrun-fallback-effort .nol-select-value");
    await part.chooseAsync(2, ".nol-teamrun-fallback-effort", Resources.modelDefaultEffort);
    await Wait.until(() => expect(part.host.fallbacks().map(t => t.effort)).toEqual([null, null]));

    expect(shown).toBe(Resources.formatEffort("high"));
  });

  it("changes an added entry's model and clears its effort, and back to the default model", async () => {
    part = await SustainSettingsPart.createAsync();
    await part.turnOnAsync();
    await part.addAsync(1);
    await Wait.until(() => expect(part.text(".nol-teamrun-fallback-model .nol-select-value")).toBe(Resources.formatDefaultModel("gpt-5")));
    await part.chooseAsync(1, ".nol-teamrun-fallback-effort", Resources.formatEffort("high"));
    await Wait.until(() => expect(part.host.fallbacks().map(t => t.effort)).toEqual(["high"]));

    await part.chooseAsync(1, ".nol-teamrun-fallback-model", "gpt-5-mini");
    await Wait.until(() => expect(part.host.fallbacks().map(t => [t.providerId, t.model, t.effort])).toEqual([["a5", "gpt-5-mini", null]]));
    const shown = part.text(".nol-teamrun-fallback-model .nol-select-value");
    await part.chooseAsync(1, ".nol-teamrun-fallback-model", Resources.formatDefaultModel("gpt-5"));
    await Wait.until(() => expect(part.host.fallbacks().map(t => t.model)).toEqual([null]));

    expect(shown).toBe("gpt-5-mini");
  });

  it("changes a saved entry's effort and model in place, clearing the effort with the model and keeping its account as text", async () => {
    part = await SustainSettingsPart.createAsync();
    part.host.fallbacks.set([new TeammateFallback("a5", "gpt-5", "high"), new TeammateFallback("a5", "gpt-5-mini", "high")]);
    await part.turnOnAsync();
    const shown = (): (string | null)[][] => part.host.fallbacks().map(t => [t.providerId, t.model, t.effort]);
    await Wait.until(() => expect(PartReads.texts(Required.of(part.rows[1]), ".nol-teamrun-fallback-model-stack .nol-select-value"))
      .toEqual(["gpt-5", Resources.formatEffort("high")]));

    await part.chooseAsync(1, ".nol-teamrun-fallback-effort", Resources.formatEffort("medium"));
    await Wait.until(() => expect(shown()).toEqual([["a5", "gpt-5", "medium"], ["a5", "gpt-5-mini", "high"]]));
    await part.chooseAsync(1, ".nol-teamrun-fallback-model", Resources.formatDefaultModel("gpt-5"));

    await Wait.until(() => expect(shown()).toEqual([["a5", null, null], ["a5", "gpt-5-mini", "high"]]));
    expect(part.root.querySelector(".nol-teamrun-fallback-connection")).toBeNull();
  });

  it("changes a saved entry's model only once its models are read", async () => {
    const reading = new DeferredResponse();
    part = await SustainSettingsPart.createAsync(true, t => t.answer(MethodName.ProviderModelCatalog, () => reading.promise));
    part.host.fallbacks.set([new TeammateFallback("a5", "gpt-5")]);
    await part.turnOnAsync();
    const before = part.modelsRead(1);

    const choosing = part.chooseAsync(1, ".nol-teamrun-fallback-model", "GPT-5 Mini");
    reading.resolve(SampleData.catalog([new ProviderModel("gpt-5", "GPT-5", "Fixture", ["high"], true, null, true),
      new ProviderModel("gpt-5-mini", "GPT-5 Mini", "Fixture", ["high"], false, null, true)]));
    await choosing;

    await Wait.until(() => expect(part.host.fallbacks().map(t => t.model)).toEqual(["gpt-5-mini"]));
    expect(before).toBe(false);
  });

  it("offers no model or effort for a saved entry whose account is gone or can't be read", async () => {
    part = await SustainSettingsPart.createAsync();
    part.host.fallbacks.set([new TeammateFallback("gone"), new TeammateFallback("g1"), new TeammateFallback("a5")]);

    await part.turnOnAsync();

    expect(part.rows.slice(1).map(t => t.querySelectorAll("nol-select").length)).toEqual([0, 0, 2]);
  });

  it("moves the focus with an entry moved up, to its Down once it reaches the top", async () => {
    part = await SustainSettingsPart.createAsync();
    part.host.fallbacks.set([new TeammateFallback("a5"), new TeammateFallback("a5", "gpt-5-mini"), new TeammateFallback("a1", "gpt-5-mini")]);
    await part.turnOnAsync();

    part.button(3, ".nol-teamrun-fallback-up").click();
    await Wait.until(() => expect(document.activeElement).toBe(part.button(2, ".nol-teamrun-fallback-up")));
    part.button(2, ".nol-teamrun-fallback-up").click();
    await Wait.until(() => expect(document.activeElement).toBe(part.button(1, ".nol-teamrun-fallback-down")));

    expect(part.host.fallbacks().map(t => [t.providerId, t.model])).toEqual([["a1", "gpt-5-mini"], ["a5", null], ["a5", "gpt-5-mini"]]);
  });

  it("moves the focus with an entry moved down, to its Up once it reaches the end", async () => {
    part = await SustainSettingsPart.createAsync();
    part.host.fallbacks.set([new TeammateFallback("a5"), new TeammateFallback("a5", "gpt-5-mini"), new TeammateFallback("a1", "gpt-5-mini")]);
    await part.turnOnAsync();

    part.button(1, ".nol-teamrun-fallback-down").click();
    await Wait.until(() => expect(document.activeElement).toBe(part.button(2, ".nol-teamrun-fallback-down")));
    part.button(2, ".nol-teamrun-fallback-down").click();
    await Wait.until(() => expect(document.activeElement).toBe(part.button(3, ".nol-teamrun-fallback-up")));

    expect(part.host.fallbacks().map(t => [t.providerId, t.model])).toEqual([["a5", "gpt-5-mini"], ["a1", "gpt-5-mini"], ["a5", null]]);
  });

  it("puts Resets soonest first under the order, checked, and writes its change", async () => {
    part = await SustainSettingsPart.createAsync();
    await part.turnOnAsync();
    const box = part.soonestBox;
    const order = part.one(".nol-teamrun-fallbacks").getBoundingClientRect();
    const choice = part.one("nol-checkbox.nol-teamrun-resets-soonest").getBoundingClientRect();
    const before = [box.checked, order.bottom <= choice.top];

    box.click();
    await Wait.until(() => expect([part.host.soonest(), part.soonestBox.checked]).toEqual([false, false]));

    expect(before).toEqual([true, true]);
  });
});
