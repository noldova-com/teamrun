/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import { Harness, Teammate } from "@noldova/teamrun.protocol";

import { ProviderChoice } from "../../../../src/app/models/provider-choice";
import { FormatterService } from "../../../../src/app/services/formatter.service";
import { Resources } from "../../../../src/resources";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { PointedRow } from "../../../fixtures/pointed-row.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SelectChoice } from "../../../fixtures/select-choice.fixture";
import { TeammateFixture } from "../../../fixtures/teammate.fixture";
import { UsageHandOffsPart } from "../../../fixtures/usage-hand-offs-part.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("UsageHandOffsComponent", () => {
  let part: UsageHandOffsPart;

  afterEach(() => part.release());

  it("says hand-offs are off while none are chosen, and offers to add one", async () => {
    part = await UsageHandOffsPart.createAsync();

    expect([part.rows, part.text(".nol-teamrun-no-usage-hand-offs"), part.add.disabled, part.root.querySelector(".nol-teamrun-usage-hand-offs-refusal")])
      .toEqual([[], Resources.usageHandOffsOff, false, null]);
  });

  it("lists each chosen teammate in order with its provider and effort, its actions at the row's end", async () => {
    part = await UsageHandOffsPart.createAsync(["t2", "t1"]);
    const row = part.rows[0]?.getBoundingClientRect();
    const remove = part.button(0, ".nol-teamrun-usage-hand-off-remove").getBoundingClientRect();
    const name = PartReads.one(part.root, ".nol-teamrun-usage-hand-off-name").getBoundingClientRect();

    const model = TestBed.inject(FormatterService).teammateModel(TeammateFixture.plain("t2", "Bob"), part.host.store.providers(), part.host.store.kinds());

    expect([PartReads.texts(part.root, ".nol-teamrun-usage-hand-off-name"), PartReads.texts(part.root, ".nol-teamrun-usage-hand-off-effort"),
      part.rows.map(t => t.querySelector("td")?.textContent?.trim()), PartReads.texts(part.root, ".nol-teamrun-usage-hand-off-model"),
      part.button(0, ".nol-teamrun-usage-hand-off-up").disabled, part.button(1, ".nol-teamrun-usage-hand-off-down").disabled,
      part.button(0, ".nol-teamrun-usage-hand-off-down").disabled, part.button(1, ".nol-teamrun-usage-hand-off-up").disabled,
      part.button(0, ".nol-teamrun-usage-hand-off-remove").getAttribute("aria-label"), name.right <= remove.left, remove.right <= (row?.right ?? 0)])
      .toEqual([["Bob", "Alice"], [Resources.formatEffort(null), Resources.formatEffort(null)], ["1", "2"], [model, model], true, true, false, false,
        Resources.formatRemove("Bob"), true, true]);
  });

  it("moves, hides and covers nothing in a row under the pointer", async () => {
    PointedRow.applyLook();
    part = await UsageHandOffsPart.createAsync(["t2", "t1"]);
    expect(part.rows).toHaveLength(2);

    for (const row of part.rows)
      expect(await PointedRow.changesAsync(PartReads.elementOf(row))).toEqual([]);
  });

  it("adds the next teammate other than itself, and holds Add once every other teammate is in", async () => {
    part = await UsageHandOffsPart.createAsync();

    part.add.click();
    await Wait.until(() => expect(part.rows).toHaveLength(1));
    part.add.click();
    await Wait.until(() => expect(part.rows).toHaveLength(2));

    expect([part.host.handOffs(), part.add.disabled, part.root.querySelectorAll("nol-select.nol-teamrun-usage-hand-off-teammate").length])
      .toEqual([["t1", "t2"], true, 2]);
  });

  it("lists only chosen teammates that are other listed teammates, and Add writes back only those", async () => {
    part = await UsageHandOffsPart.createAsync(["t0", "gone", "t1"]);
    const shown = [PartReads.texts(part.root, ".nol-teamrun-usage-hand-off-name"), part.add.disabled];

    part.add.click();
    await Wait.until(() => expect(part.rows).toHaveLength(2));

    expect([shown, part.host.handOffs()]).toEqual([[["Alice"], false], ["t1", "t2"]]);
  });

  it("replaces only the row whose teammate is changed, naming each choice by its position", async () => {
    part = await UsageHandOffsPart.createAsync([], [TeammateFixture.plain("t3", "Carol")]);
    part.add.click();
    await Wait.until(() => expect(part.rows).toHaveLength(1));
    part.add.click();
    await Wait.until(() => expect(part.rows).toHaveLength(2));
    const labels = [0, 1].map(t => part.choice(t).getAttribute("aria-label"));

    await SelectChoice.chooseAsync(part.choice(1), "Carol");
    await Wait.until(() => expect(part.host.handOffs()).toEqual(["t1", "t3"]));

    expect(labels).toEqual([`${Resources.formatUsageHandOffField(1)}, Alice`, `${Resources.formatUsageHandOffField(2)}, Bob`]);
  });

  it("moves a teammate down and removes one", async () => {
    part = await UsageHandOffsPart.createAsync(["t1", "t2"]);

    part.button(0, ".nol-teamrun-usage-hand-off-down").click();
    await Wait.until(() => expect(part.host.handOffs()).toEqual(["t2", "t1"]));
    part.button(1, ".nol-teamrun-usage-hand-off-remove").click();
    await Wait.until(() => expect(part.rows).toHaveLength(1));

    expect(part.host.handOffs()).toEqual(["t2"]);
  });

  it("moves a teammate up", async () => {
    part = await UsageHandOffsPart.createAsync(["t1", "t2"]);

    part.button(1, ".nol-teamrun-usage-hand-off-up").click();
    await Wait.until(() => expect(PartReads.texts(part.root, ".nol-teamrun-usage-hand-off-name")).toEqual(["Bob", "Alice"]));

    expect([part.host.handOffs(), part.button(0, ".nol-teamrun-usage-hand-off-up").disabled]).toEqual([["t2", "t1"], true]);
  });

  it("chooses another teammate in an added row, keeping the row a choice", async () => {
    part = await UsageHandOffsPart.createAsync();
    part.add.click();
    await Wait.until(() => expect(part.rows).toHaveLength(1));

    await SelectChoice.chooseAsync(part.choice(0), "Bob");
    await Wait.until(() => expect(part.host.handOffs()).toEqual(["t2"]));

    expect(part.text("nol-select.nol-teamrun-usage-hand-off-teammate .nol-select-value")).toBe("Bob");
  });

  it("offers in each added row only the teammates no other row has chosen", async () => {
    part = await UsageHandOffsPart.createAsync();
    part.add.click();
    await Wait.until(() => expect(part.rows).toHaveLength(1));
    part.add.click();
    await Wait.until(() => expect(part.rows).toHaveLength(2));

    const first = await SelectChoice.chooseAsync(part.choice(0), "Alice");
    const second = await SelectChoice.chooseAsync(part.choice(1), "Bob");

    expect([first, second, part.host.handOffs()]).toEqual([["Alice"], ["Bob"], ["t1", "t2"]]);
  });

  it("names a teammate's provider, and says Unavailable when its provider is gone", async () => {
    part = await UsageHandOffsPart.createAsync(["t1", "t3"], [new Teammate("t3", "Carol", null, "missing", Harness.Provider, null, null, "t", "t")]);

    expect(PartReads.texts(part.root, ".nol-teamrun-usage-hand-off-provider"))
      .toEqual([ProviderChoice.ofProvider(SampleData.provider, part.host.store.kinds()).fullLabel, Resources.unavailableTeammateLabel]);
  });

  it("shows only its heading and a held Add, described by the reason, while hand-offs can't start", async () => {
    part = await UsageHandOffsPart.createAsync(["t1"]);
    part.host.reasonId.set("why");
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-usage-hand-offs-off")).not.toBeNull());
    const heading = part.one(".nol-teamrun-usage-hand-offs-heading").getBoundingClientRect();
    const add = part.add.getBoundingClientRect();

    expect([part.text(".nol-teamrun-usage-hand-offs-heading"), part.add.disabled, part.add.getAttribute("aria-describedby"), part.root.querySelector("table"),
      heading.right <= add.left]).toEqual([Resources.usageHandOffsTitle, true, "why", null, true]);
  });

  it("holds its controls while disabled and shows a refusal", async () => {
    part = await UsageHandOffsPart.createAsync(["t1"], [TeammateFixture.plain("t3", "Carol")]);
    part.add.click();
    await Wait.until(() => expect(part.rows).toHaveLength(2));
    const choice = part.choice(1);
    const before = [part.add.disabled, choice.getAttribute("aria-disabled"), part.button(0, ".nol-teamrun-usage-hand-off-down").disabled,
      part.button(1, ".nol-teamrun-usage-hand-off-up").disabled];
    part.host.disabled.set(true);
    part.host.refusal.set("Hand-offs need sustain.");
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-usage-hand-offs-refusal")).not.toBeNull());
    const table = part.one("nol-configuration-table").getBoundingClientRect();
    const refusal = part.one(".nol-teamrun-usage-hand-offs-refusal").getBoundingClientRect();

    expect([before, part.add.disabled, choice.getAttribute("aria-disabled"), part.button(0, ".nol-teamrun-usage-hand-off-down").disabled,
      part.button(1, ".nol-teamrun-usage-hand-off-up").disabled, part.button(0, ".nol-teamrun-usage-hand-off-remove").disabled,
      part.text(".nol-teamrun-usage-hand-offs-refusal"), table.bottom <= refusal.top])
      .toEqual([[false, null, false, false], true, "true", true, true, true, "Hand-offs need sustain.", true]);
  });
});
