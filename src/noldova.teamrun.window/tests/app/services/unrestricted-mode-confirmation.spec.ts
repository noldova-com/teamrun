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
import { ConfirmDialogPart } from "../../fixtures/confirm-dialog-part.fixture";

describe("UnrestrictedModeConfirmation", () => {
  const unrestricted = new ProviderMode("yolo", "Full access", "Runs every command.", true);
  let chosen: string[];

  beforeEach(() => {
    TestBed.configureTestingModule({});
    chosen = [];
  });

  afterEach(async () => {
    await ConfirmDialogPart.closedAsync();
  });

  it("chooses a restricted mode, or none, at once", () => {
    UnrestrictedModeConfirmation.choose(TestBed.inject(DialogService), new ProviderMode("ask", "Ask first"), "Codex", () => chosen.push("ask"));
    UnrestrictedModeConfirmation.choose(TestBed.inject(DialogService), undefined, "Codex", () => chosen.push("none"));

    expect([chosen, ConfirmDialogPart.isOpen]).toEqual([["ask", "none"], false]);
  });

  it("asks before an unrestricted mode, naming the mode and what it means, opens on Cancel, and chooses it once confirmed", async () => {
    UnrestrictedModeConfirmation.choose(TestBed.inject(DialogService), unrestricted, "Codex", () => chosen.push("yolo"));
    const dialog = await ConfirmDialogPart.openedAsync();
    const asked = [dialog.title, dialog.confirmLabel, dialog.text.includes(Resources.formatUnrestrictedModeText("Codex", "Runs every command.")),
      dialog.isOpenedOnCancel, chosen.length];

    await ConfirmDialogPart.answerAsync(true);

    expect([asked, chosen]).toEqual([[Resources.formatUnrestrictedModeTitle("Full access"), Resources.formatUseMode("Full access"), true, true, 0], ["yolo"]]);
  });

  it("chooses nothing when the question is closed", async () => {
    UnrestrictedModeConfirmation.choose(TestBed.inject(DialogService), unrestricted, "Codex", () => chosen.push("yolo"));
    await ConfirmDialogPart.openedAsync();

    await ConfirmDialogPart.answerAsync(false);

    expect(chosen).toEqual([]);
  });
});
