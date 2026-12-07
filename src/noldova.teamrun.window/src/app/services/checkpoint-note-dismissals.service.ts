/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DestroyRef, Injectable, type WritableSignal, inject, signal } from "@angular/core";

import "@noldova/context.core";

import { Resources } from "../../resources";

@Injectable({ providedIn: "root" })
export class CheckpointNoteDismissalsService {
  private readonly dismissed: WritableSignal<readonly string[]> = signal(CheckpointNoteDismissalsService.read());

  public constructor() {
    const listener = (event: StorageEvent): void => {
      if (event.key === Resources.dismissedCheckpointNotesStorageKey)
        this.dismissed.set(CheckpointNoteDismissalsService.read());
    };
    globalThis.addEventListener("storage", listener);
    inject(DestroyRef).onDestroy(() => globalThis.removeEventListener("storage", listener));
  }

  public isDismissed(replyId: string): boolean {
    return this.dismissed().includes(replyId);
  }

  public dismiss(replyId: string): void {
    const stored = CheckpointNoteDismissalsService.read();
    const kept = [...this.dismissed().filter(t => !stored.includes(t)), ...stored].filter(t => t !== replyId).concat(replyId)
      .slice(-Resources.maximumDismissedCheckpointNotes);
    this.dismissed.set(kept);
    try {
      globalThis.localStorage.setItem(Resources.dismissedCheckpointNotesStorageKey, JSON.stringify(kept));
    }
    catch {
      return;
    }
  }

  private static read(): readonly string[] {
    let value: unknown;
    try {
      value = JSON.parse(globalThis.localStorage.getItem(Resources.dismissedCheckpointNotesStorageKey) ?? "[]");
    }
    catch {
      return [];
    }
    return Array.isArray(value) ? value.filter((t: unknown): t is string => Object.isString(t)) : [];
  }
}
