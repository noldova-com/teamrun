/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import { TodayGroup } from "../../../src/app/enums/today-group";
import { TodayGroupFoldsService } from "../../../src/app/services/today-group-folds.service";
import { Resources } from "../../../src/resources";

describe("TodayGroupFoldsService", () => {
  const openWindow = (): TodayGroupFoldsService => {
    TestBed.resetTestingModule();
    return TestBed.inject(TodayGroupFoldsService);
  };
  const openOf = (folds: TodayGroupFoldsService): readonly TodayGroup[] => Object.values(TodayGroup).filter(t => folds.isOpen(t));

  afterEach(() => localStorage.removeItem(Resources.closedTodayGroupsStorageKey));

  it("starts with only Finished folded, and keeps what the person opened and folded in the next window", () => {
    const first = openWindow();
    expect(openOf(first)).toEqual([TodayGroup.Needs, TodayGroup.Working]);
    first.toggle(TodayGroup.Finished);
    expect(openOf(openWindow())).toEqual([TodayGroup.Needs, TodayGroup.Working, TodayGroup.Finished]);
    first.toggle(TodayGroup.Working);

    expect(openOf(openWindow())).toEqual([TodayGroup.Needs, TodayGroup.Finished]);
  });

  it.each(["not json", "{\"Finished\":true}"])("folds only Finished when it kept %s", text => {
    localStorage.setItem(Resources.closedTodayGroupsStorageKey, text);

    expect(openOf(openWindow())).toEqual([TodayGroup.Needs, TodayGroup.Working]);
  });
});
