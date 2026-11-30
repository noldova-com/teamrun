/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { ProviderMode } from "@noldova/teamrun.protocol";
import { DialogService } from "@noldova/ui.components.angular";

import { UnrestrictedModeConfirmation } from "../../../src/app/services/unrestricted-mode-confirmation";
import { Resources } from "../../../src/resources";
import { PartReads } from "../../fixtures/part-reads.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("UnrestrictedModeConfirmation", () => {
  const unrestricted = new ProviderMode("yolo", "Full access", "Runs every command.", true);
  let chosen: string[];

  beforeEach(() => {
    TestBed.configureTestingModule({});
    chosen = [];
  });

  afterEach(async () => {
    await Wait.until(() => expect(document.querySelector("nol-teamrun-confirm-dialog")).toBeNull());
  });

  it("chooses a restricted mode, or none, at once", () => {
    UnrestrictedModeConfirmation.choose(TestBed.inject(DialogService), new ProviderMode("ask", "Ask first"), "Codex", () => chosen.push("ask"));
    UnrestrictedModeConfirmation.choose(TestBed.inject(DialogService), undefined, "Codex", () => chosen.push("none"));

    expect([chosen, document.querySelector("nol-teamrun-confirm-dialog")]).toEqual([["ask", "none"], null]);
  });

  it("asks before an unrestricted mode, naming the mode and what it means, and chooses it once confirmed", async () => {
    UnrestrictedModeConfirmation.choose(TestBed.inject(DialogService), unrestricted, "Codex", () => chosen.push("yolo"));
    await Wait.until(() => expect(document.querySelector("nol-teamrun-confirm-dialog")).not.toBeNull());
    const asked = [PartReads.text(document, "nol-teamrun-confirm-dialog .nol-dialog-title"), PartReads.text(document, "nol-teamrun-confirm-dialog .nol-teamrun-confirm"),
      document.querySelector("nol-teamrun-confirm-dialog")?.textContent?.includes(Resources.formatUnrestrictedModeText("Codex", "Runs every command.")), chosen.length];

    PartReads.one(document, "nol-teamrun-confirm-dialog .nol-teamrun-confirm").click();
    await Wait.until(() => expect(chosen).toEqual(["yolo"]));

    expect(asked).toEqual([Resources.formatUnrestrictedModeTitle("Full access"), Resources.formatUseMode("Full access"), true, 0]);
  });

  it("chooses nothing when the question is closed", async () => {
    UnrestrictedModeConfirmation.choose(TestBed.inject(DialogService), unrestricted, "Codex", () => chosen.push("yolo"));
    await Wait.until(() => expect(document.querySelector("nol-teamrun-confirm-dialog")).not.toBeNull());

    PartReads.one(document, "nol-teamrun-confirm-dialog .nol-teamrun-cancel").click();
    await Wait.until(() => expect(document.querySelector("nol-teamrun-confirm-dialog")).toBeNull());

    expect(chosen).toEqual([]);
  });
});
