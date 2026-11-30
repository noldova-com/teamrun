/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TeammateFallback } from "@noldova/teamrun.protocol";

import { ProviderChoice } from "../../../../src/app/models/provider-choice";
import { Resources } from "../../../../src/resources";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SelectChoice } from "../../../fixtures/select-choice.fixture";
import { SustainSettingsPart } from "../../../fixtures/sustain-settings-part.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("SustainSettingsComponent", () => {
  let part: SustainSettingsPart;

  afterEach(() => part.release());

  it("is a group named by its heading, with its switch off and no fallback order until it is on", async () => {
    part = await SustainSettingsPart.createAsync();
    const section = part.one(".nol-teamrun-sustain");

    expect([section.getAttribute("aria-labelledby"), part.text(".nol-teamrun-sustain-heading"), section.getAttribute("aria-describedby"),
      part.switch.checked, part.root.querySelector(".nol-teamrun-fallbacks, .nol-teamrun-sustain-hint")])
      .toEqual(["nol-teamrun-sustain-heading", Resources.sustainGroupLabel, null, false, null]);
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

  it("lists the teammate's own choice first, then adds another provider that reads its limits, moving there in a new session", async () => {
    part = await SustainSettingsPart.createAsync();
    await part.turnOnAsync();
    const own = PartReads.texts(part.one(".nol-teamrun-fallback-own"), ".nol-teamrun-fallback-line");

    await part.addAsync(1);

    expect([own[0]?.includes("Work"), own[1], part.host.fallbacks().map(t => t.providerId), part.text(".nol-teamrun-fallback-way")])
      .toEqual([true, Resources.sustainOwnChoiceWay, ["a5"], Resources.sustainNewSessionWay]);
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

  it("holds every control while disabled and shows a refusal under the order", async () => {
    part = await SustainSettingsPart.createAsync();
    await part.turnOnAsync();
    part.host.disabled.set(true);
    part.host.refusal.set("Turn off sustain first.");
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-sustain-refusal")).not.toBeNull());

    expect([PartReads.buttonOf(part.one(".nol-teamrun-add-fallback")).disabled, part.switch.getAttribute("aria-disabled"), part.text(".nol-teamrun-sustain-refusal"),
      part.one(".nol-teamrun-fallbacks").getBoundingClientRect().bottom <= part.one(".nol-teamrun-sustain-refusal").getBoundingClientRect().top])
      .toEqual([true, "true", "Turn off sustain first.", true]);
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

  it("shows a saved model and effort the catalog doesn't list as unlisted", async () => {
    part = await SustainSettingsPart.createAsync();
    part.host.fallbacks.set([new TeammateFallback("a5", "old-model", "turbo")]);

    await part.turnOnAsync();

    expect(PartReads.texts(PartReads.elementOf(part.rows[1]), ".nol-teamrun-fallback-model-stack .nol-teamrun-fallback-line"))
      .toEqual([Resources.formatUnlisted("old-model"), Resources.formatUnlisted(Resources.formatEffort("turbo"))]);
  });

  it("names a saved provider that is gone or can't read its limits as unavailable", async () => {
    part = await SustainSettingsPart.createAsync();
    part.host.fallbacks.set([new TeammateFallback("gone"), new TeammateFallback("g1")]);

    await part.turnOnAsync();

    expect(part.rows.slice(1).map(t => PartReads.text(t, ".nol-teamrun-fallback-line")))
      .toEqual([Resources.unavailableTeammateLabel, Resources.unavailableTeammateLabel]);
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

    await SelectChoice.chooseAsync(part.choice(1, ".nol-teamrun-fallback-connection"), work);
    await Wait.until(() => expect(part.host.fallbacks().map(t => [t.providerId, t.model, t.effort])).toEqual([["a1", null, null]]));

    expect(part.text(".nol-teamrun-fallback-connection .nol-select-value")).toBe(work);
  });

  it("changes an added entry's effort", async () => {
    part = await SustainSettingsPart.createAsync();
    await part.turnOnAsync();
    await part.addAsync(1);
    await Wait.until(() => expect(part.text(".nol-teamrun-fallback-model .nol-select-value")).toBe(Resources.formatDefaultModel("gpt-5")));

    await SelectChoice.chooseAsync(part.choice(1, ".nol-teamrun-fallback-effort"), Resources.formatEffort("high"));
    await Wait.until(() => expect(part.host.fallbacks().map(t => [t.providerId, t.model, t.effort])).toEqual([["a5", null, "high"]]));

    expect(part.text(".nol-teamrun-fallback-effort .nol-select-value")).toBe(Resources.formatEffort("high"));
  });

  it("changes an added entry's model and clears its effort", async () => {
    part = await SustainSettingsPart.createAsync();
    await part.turnOnAsync();
    await part.addAsync(1);
    await Wait.until(() => expect(part.text(".nol-teamrun-fallback-model .nol-select-value")).toBe(Resources.formatDefaultModel("gpt-5")));
    await SelectChoice.chooseAsync(part.choice(1, ".nol-teamrun-fallback-effort"), Resources.formatEffort("high"));
    await Wait.until(() => expect(part.host.fallbacks().map(t => t.effort)).toEqual(["high"]));

    await SelectChoice.chooseAsync(part.choice(1, ".nol-teamrun-fallback-model"), "gpt-5-mini");
    await Wait.until(() => expect(part.host.fallbacks().map(t => [t.providerId, t.model, t.effort])).toEqual([["a5", "gpt-5-mini", null]]));

    expect(part.text(".nol-teamrun-fallback-model .nol-select-value")).toBe("gpt-5-mini");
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
