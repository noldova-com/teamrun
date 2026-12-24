/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import { TaskGroupFoldsService } from "../../src/app/services/task-group-folds.service";

export class TaskGroupStorage {
  public static readonly key: string = "teamrun.closedTaskGroups";

  public static get stored(): string | null {
    return localStorage.getItem(TaskGroupStorage.key);
  }

  public static openWindow(): TaskGroupFoldsService {
    TestBed.resetTestingModule();
    return TestBed.inject(TaskGroupFoldsService);
  }

  public static writeElsewhere(key: string, value: string): void {
    localStorage.setItem(key, value);
    globalThis.dispatchEvent(new StorageEvent("storage", { key, newValue: value }));
  }

  public static clear(): void {
    localStorage.removeItem(TaskGroupStorage.key);
  }
}
