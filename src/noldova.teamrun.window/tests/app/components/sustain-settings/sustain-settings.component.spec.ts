/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../../../../src/resources";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { SustainSettingsPart } from "../../../fixtures/sustain-settings-part.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("SustainSettingsComponent", () => {
  let part: SustainSettingsPart;

  afterEach(() => part.release());

  it("is a group named by its heading, with its switch off and no fallback order until it is on", async () => {
    part = await SustainSettingsPart.createAsync();
    const section = part.one(".nol-teamrun-sustain");

    expect([section.getAttribute("aria-labelledby"), part.text(".nol-teamrun-sustain-heading"), section.getAttribute("aria-describedby"),
      part.switch.getAttribute("aria-checked"), part.root.querySelector(".nol-teamrun-fallbacks, .nol-teamrun-sustain-hint")])
      .toEqual(["nol-teamrun-sustain-heading", Resources.sustainGroupLabel, null, "false", null]);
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
});
