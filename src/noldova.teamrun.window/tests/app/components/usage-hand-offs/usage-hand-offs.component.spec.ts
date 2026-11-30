/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../../../../src/resources";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { UsageHandOffsPart } from "../../../fixtures/usage-hand-offs-part.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("UsageHandOffsComponent", () => {
  let part: UsageHandOffsPart;

  afterEach(() => part.release());

  it("says hand-offs are off while none are chosen, and offers to add one", async () => {
    part = await UsageHandOffsPart.createAsync();

    expect([part.rows, part.text(".nol-teamrun-no-usage-hand-offs"), part.add.disabled]).toEqual([[], Resources.usageHandOffsOff, false]);
  });

  it("lists each chosen teammate in order with its provider and effort, its actions at the row's end", async () => {
    part = await UsageHandOffsPart.createAsync(["t2", "t1"]);
    const row = part.rows[0]?.getBoundingClientRect();
    const remove = part.button(0, ".nol-teamrun-usage-hand-off-remove").getBoundingClientRect();
    const name = PartReads.one(part.root, ".nol-teamrun-usage-hand-off-name").getBoundingClientRect();

    expect([PartReads.texts(part.root, ".nol-teamrun-usage-hand-off-name"), PartReads.texts(part.root, ".nol-teamrun-usage-hand-off-effort"),
      part.button(0, ".nol-teamrun-usage-hand-off-up").disabled, part.button(1, ".nol-teamrun-usage-hand-off-down").disabled,
      part.button(0, ".nol-teamrun-usage-hand-off-remove").getAttribute("aria-label"), name.right <= remove.left, remove.right <= (row?.right ?? 0)])
      .toEqual([["Bob", "Alice"], [Resources.formatEffort(null), Resources.formatEffort(null)], true, true, Resources.formatRemove("Bob"), true, true]);
  });

  it("adds the next teammate other than itself, and holds Add once every other teammate is in", async () => {
    part = await UsageHandOffsPart.createAsync();

    part.add.click();
    await Wait.until(() => expect(part.rows).toHaveLength(1));
    part.add.click();
    await Wait.until(() => expect(part.rows).toHaveLength(2));

    expect([part.host.handOffs(), part.add.disabled, part.root.querySelectorAll("nol-select.nol-teamrun-usage-hand-off-teammate").length]).toEqual([["t1", "t2"], true, 2]);
  });

  it("moves a teammate down and removes one", async () => {
    part = await UsageHandOffsPart.createAsync(["t1", "t2"]);

    part.button(0, ".nol-teamrun-usage-hand-off-down").click();
    await Wait.until(() => expect(part.host.handOffs()).toEqual(["t2", "t1"]));
    part.button(1, ".nol-teamrun-usage-hand-off-remove").click();
    await Wait.until(() => expect(part.rows).toHaveLength(1));

    expect(part.host.handOffs()).toEqual(["t2"]);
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
    part = await UsageHandOffsPart.createAsync(["t1"]);
    part.host.disabled.set(true);
    part.host.refusal.set("Hand-offs need sustain.");
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-usage-hand-offs-refusal")).not.toBeNull());

    expect([part.add.disabled, part.button(0, ".nol-teamrun-usage-hand-off-remove").disabled, part.text(".nol-teamrun-usage-hand-offs-refusal")])
      .toEqual([true, true, "Hand-offs need sustain."]);
  });
});
