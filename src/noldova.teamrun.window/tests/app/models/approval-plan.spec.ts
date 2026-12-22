/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";
import { Approval, ApprovalKind, ApprovalStatus } from "@noldova/teamrun.protocol";

import { SampleData } from "../../fixtures/sample-data.fixture";
import { ApprovalPermission } from "../../../src/app/models/approval-permission";
import { ApprovalPlan } from "../../../src/app/models/approval-plan";

describe("ApprovalPlan", () => {
  const flip = String.fromCodePoint(0x202e);
  const ask = (kind: ApprovalKind, payload: JsonValue): Approval => new Approval("ap1", "m2", kind, "create_plan", "Tidy", payload, SampleData.approval.options,
    ApprovalStatus.Pending, null, SampleData.timestamp, null);

  it("reads a plan as it is, and no plan where there is none", () => {
    const asked = [ask(ApprovalKind.Plan, { plan: `# Tidy${flip}` }), ask(ApprovalKind.Plan, { plan: " " }), ask(ApprovalKind.Plan, { plan: 3 }), ask(ApprovalKind.Plan, null),
      ask(ApprovalKind.Plan, ["# Tidy"]), ask(ApprovalKind.Tool, { plan: "# Tidy" })];

    expect(asked.map(t => ApprovalPlan.of(t))).toEqual([{ text: `# Tidy${flip}`, steps: [] }, null, null, null, null, null]);
  });

  it("reads the steps, with their unseen characters by their codes, and leaves them out of the text beside the plan", () => {
    const asked = ask(ApprovalKind.Plan, { plan: "# Tidy", Steps: [{ text: `Drop${flip}`, details: `then${flip}\n  check`, state: `Done${flip}\nnow` },
      { text: "Later", steps: [{ text: "Ship" }] }], input: { name: "Tidy" } });

    expect(ApprovalPlan.of(asked)?.steps).toEqual([
      { text: "Drop\\u{202E}", details: "then\\u{202E}\n  check", state: "Done\\u{202E}\\u{000A}now", steps: [] },
      { text: "Later", details: null, state: null, steps: [{ text: "Ship", details: null, state: null, steps: [] }] }]);
    expect(ApprovalPermission.toRequest(asked, "Alice", null, "Cursor").details).toBe("name: Tidy");
  });

  it.each<[string, JsonValue]>([
    ["text", "Ship"],
    ["a step that isn't an object", [{ text: "Ship" }, "Tell"]],
    ["a step that is a list", [["Ship"]]],
    ["a step without text", [{ details: "Ship" }]],
    ["details that aren't text", [{ text: "Ship", details: 3 }]],
    ["a state that isn't text", [{ text: "Ship", state: 3 }]],
    ["inner steps that aren't a list", [{ text: "Ship", steps: "Tell" }]],
    ["an inner step that can't be read", [{ text: "Later", steps: [{ text: "Ship" }, 3] }]],
    ["a field it doesn't know", [{ text: "Ship", owner: "Ann" }]]
  ])("shows steps it can't read as text beside the plan: %s", (_name, steps) => {
    const asked = ask(ApprovalKind.Plan, { plan: "# Tidy", Steps: steps });

    expect(ApprovalPlan.of(asked)?.steps).toEqual([]);
    expect(ApprovalPermission.toRequest(asked, "Alice", null, "Cursor").details).toBe(`Steps: ${typeof steps === "string" ? steps : JSON.stringify(steps)}`);
  });

  it("shows steps beside a blank plan as text", () => {
    expect(ApprovalPermission.toRequest(ask(ApprovalKind.Plan, { plan: " ", Steps: [{ text: "Ship" }] }), "Alice", null, "Cursor").details).toContain("Steps: [{\"text\":\"Ship\"}]");
  });
});
