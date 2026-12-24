/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { TaskGroup } from "../../../src/app/enums/task-group";
import type { TaskGroupFoldsService } from "../../../src/app/services/task-group-folds.service";
import { TaskGroupStorage } from "../../fixtures/task-group-storage.fixture";

describe("TaskGroupFoldsService", () => {
  const openOf = (folds: TaskGroupFoldsService): boolean[] => [folds.isOpen(TaskGroup.Running), folds.isOpen(TaskGroup.Reminders)];

  afterEach(() => {
    vi.restoreAllMocks();
    TaskGroupStorage.clear();
  });

  it("starts with both groups open, and keeps what was closed and opened again in this window and the next", () => {
    const first = TaskGroupStorage.openWindow();
    expect(openOf(first)).toEqual([true, true]);
    first.toggle(TaskGroup.Reminders);
    first.toggle(TaskGroup.Running);
    expect([openOf(first), openOf(TaskGroupStorage.openWindow())]).toEqual([[false, false], [false, false]]);

    const next = TaskGroupStorage.openWindow();
    next.toggle(TaskGroup.Reminders);
    expect([openOf(next), openOf(TaskGroupStorage.openWindow()), TaskGroupStorage.stored]).toEqual([[false, true], [false, true], "[\"Running\"]"]);
  });

  it("follows another window's change of its own key only, and stops once its window closes", () => {
    const closed = TaskGroupStorage.openWindow();
    const open = TaskGroupStorage.openWindow();
    TaskGroupStorage.writeElsewhere(TaskGroupStorage.key, "[\"Running\"]");
    localStorage.setItem(TaskGroupStorage.key, "[\"Running\",\"Reminders\"]");
    TaskGroupStorage.writeElsewhere("teamrun.otherSetting", "1");
    localStorage.removeItem("teamrun.otherSetting");

    expect([openOf(open), openOf(closed)]).toEqual([[false, true], [true, true]]);
  });

  it.each(["not json", "{\"Running\":true}", "[\"Finished\",1,null]"])("opens both groups when it kept %s", text => {
    localStorage.setItem(TaskGroupStorage.key, text);

    expect(openOf(TaskGroupStorage.openWindow())).toEqual([true, true]);
  });

  it("folds for this window when the storage can't be read or written", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("Storage is off.");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("Storage is full.");
    });
    const folds = TaskGroupStorage.openWindow();
    expect(openOf(folds)).toEqual([true, true]);
    folds.toggle(TaskGroup.Running);

    expect(openOf(folds)).toEqual([false, true]);
  });
});
