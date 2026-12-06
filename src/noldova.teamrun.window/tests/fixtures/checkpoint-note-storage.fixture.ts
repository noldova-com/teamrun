/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";

import { CheckpointNoteDismissalsService } from "../../src/app/services/checkpoint-note-dismissals.service";

export class CheckpointNoteStorage {
  public static readonly key: string = "teamrun.dismissedCheckpointNotes";

  public static get stored(): unknown {
    return JSON.parse(localStorage.getItem(CheckpointNoteStorage.key) ?? "null");
  }

  public static openWindow(): CheckpointNoteDismissalsService {
    TestBed.resetTestingModule();
    return TestBed.inject(CheckpointNoteDismissalsService);
  }

  public static writeElsewhere(key: string, value: string): void {
    localStorage.setItem(key, value);
    globalThis.dispatchEvent(new StorageEvent("storage", { key, newValue: value }));
  }

  public static clear(): void {
    localStorage.removeItem(CheckpointNoteStorage.key);
  }
}
