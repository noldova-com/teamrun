/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AuthStatus, Provider, ProviderKind } from "@noldova/teamrun.protocol";

import { TakenKind } from "../../../src/app/models/taken-kind";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("TakenKind", () => {
  it("gives each single-account kind that already has a provider, with its reason", () => {
    const single = new ProviderKind("codex", "Codex", true, false, null, null, false, null, false, "One account per machine.");
    const spare = new ProviderKind("grok", "Grok", true, false, null, null, false, null, false, "One account per machine.");
    const many = new ProviderKind("claude", "Claude", true);
    const claude = new Provider("a2", "claude", "Home", "D:\\profiles\\claude", AuthStatus.LoggedIn, null, "1.0", SampleData.timestamp, null, SampleData.timestamp);

    expect([...TakenKind.reasons([single, spare, many], [SampleData.provider, claude])]).toEqual([["codex", "One account per machine."]]);
  });

  it("picks the first candidate that is given and not taken, or the last resort", () => {
    const taken = new Map([["codex", "Taken."]]);

    expect([TakenKind.firstFree(taken, [null, undefined, "codex", "grok"], "claude"), TakenKind.firstFree(taken, ["codex", null], "claude")])
      .toEqual(["grok", "claude"]);
  });
});
