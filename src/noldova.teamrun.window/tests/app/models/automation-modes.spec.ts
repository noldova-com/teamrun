/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { AuthStatus, AutomationModeLevel, Provider, ProviderMode } from "@noldova/teamrun.protocol";

import { AutomationModes } from "../../../src/app/models/automation-modes";
import { ModelCatalog } from "../../../src/app/models/model-catalog";
import { Resources } from "../../../src/resources";

describe("AutomationModes", () => {
  const provider = new Provider("a1", "codex", "Codex", "/profiles/a1", AuthStatus.LoggedIn, null, null, null, null, "t");
  const read = new ProviderMode("read", "Read only", null, false, true);
  const ask = new ProviderMode("ask", "Ask first", null, false, false, false, true);
  const edit = new ProviderMode("edit", "Edit files", null, false, false, true);
  const all = new ProviderMode("all", "Full access", null, true);
  const odd = new ProviderMode("odd", "Something else");
  const plan = new ProviderMode("plan", "Plan", null, false, true);
  const every = [read, ask, edit, all, odd, plan];
  const catalogOf = (modes: readonly ProviderMode[], failed: boolean = false): ModelCatalog =>
    new ModelCatalog([], 1, failed, null, false, null, false, modes, "ask", false, "plan");
  const modesOf = (mode: string | null): AutomationModes => new AutomationModes(catalogOf(every), provider, mode);

  it("offers only the modes below the one the teammate has, every one below full access, and never the plan mode", () => {
    expect([null, "read", "ask", "edit", "all", "odd", "gone"].map(t => `${String(t)}: ${modesOf(t).lower.map(u => u.id).join()}`)).toEqual([
      "null: read", "read: ", "ask: read", "edit: read,ask", "all: read,ask,edit,odd", "odd: read", "gone: read"]);
  });

  it("names a mode, the teammate's own for none, and one the provider no longer has by its id", () => {
    const modes = modesOf("edit");

    expect([modes.nameOf(null), modes.nameOf("ask"), modes.nameOf("gone"), modes.isOwn("edit"), modes.isOwn("ask"), modes.ownId, modesOf("gone").ownId])
      .toEqual(["Edit files", "Ask first", "gone", true, false, "edit", "gone"]);
    expect([modesOf(null).ownId, new AutomationModes(new ModelCatalog([], 1, true), provider, null).ownId]).toEqual(["ask", null]);
  });

  it("says of a mode what it shows: its provider, its id and what it allows, or that TeamRun can't tell", () => {
    expect([null, "read", "ask", "edit", "all", "odd", "gone"].map(t => modesOf("edit").shownAs(t))).toEqual([new AutomationModeLevel("codex", "edit", 2),
      new AutomationModeLevel("codex", "read", 0), new AutomationModeLevel("codex", "ask", 1), new AutomationModeLevel("codex", "edit", 2),
      new AutomationModeLevel("codex", "all", 3), new AutomationModeLevel("codex", "odd", null), new AutomationModeLevel("codex", "gone", null)]);
  });

  it("calls a mode stricter only when it allows less, and takes an unknown running mode for the most and an unknown chosen one for asking", () => {
    const stricter = every.map(t => `${t.id}: ${every.filter(u => AutomationModes.isStricter(t, u)).map(u => u.id).join()}`);

    expect(stricter).toEqual(["read: ask,edit,all,odd", "ask: edit,all,odd", "edit: all,odd", "all: ", "odd: edit,all,odd", "plan: ask,edit,all,odd"]);
  });

  it("warns of a mode in which the teammate asks nothing, of an unknown one and of a provider without modes", () => {
    const warnings = [null, "read", "ask", "edit", "odd", "gone"].map(t => modesOf("all").warningOf(t));

    expect(warnings).toEqual([Resources.automationUnrestrictedWarning, null, null, null, Resources.automationUnknownModeWarning, Resources.automationUnknownModeWarning]);
    expect(new AutomationModes(catalogOf([]), provider, null).warningOf(null)).toBe(Resources.formatAutomationWithoutModes("Codex"));
    expect(new AutomationModes(catalogOf([], true), provider, null).warningOf(null)).toBe(Resources.automationUnknownModeWarning);
  });

  it("says shortly that a mode asks nothing, and only that it may of an unknown one and of a provider without modes", () => {
    const notes = [null, "read", "ask", "edit", "odd", "gone"].map(t => modesOf("all").noteOf(t));

    expect(notes).toEqual([Resources.automationRunsUnasked, null, null, null, Resources.automationMayRunUnasked, Resources.automationMayRunUnasked]);
    expect(new AutomationModes(catalogOf([]), provider, null).noteOf(null)).toBe(Resources.automationMayRunUnasked);
  });
});
