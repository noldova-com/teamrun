/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import { AutomationSection } from "../../../src/app/enums/automation-section";
import { AutomationFoldsService } from "../../../src/app/services/automation-folds.service";

describe("AutomationFoldsService", () => {
  const key = "teamrun.closedAutomationSections";
  const openWindow = (): AutomationFoldsService => {
    TestBed.resetTestingModule();
    return TestBed.inject(AutomationFoldsService);
  };
  const openOf = (folds: AutomationFoldsService): boolean[] => Object.values(AutomationSection).map(t => folds.isOpen(t));

  afterEach(() => localStorage.removeItem(key));

  it("starts with every group open, and keeps what a person folds under a key of its own", () => {
    const first = openWindow();
    const before = openOf(first);
    first.toggle(AutomationSection.Runs);

    expect([before, openOf(first), openOf(openWindow()), localStorage.getItem(key)]).toEqual([
      [true, true, true], [true, true, false], [true, true, false], "[\"Runs\"]"]);
  });
});
