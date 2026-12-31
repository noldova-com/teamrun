/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DestroyRef, type WritableSignal, inject, signal } from "@angular/core";

import "@noldova/context.core";

export abstract class GroupFolds<T extends string> {
  private readonly storageKey: string;
  private readonly groups: readonly T[];
  private readonly closedAtFirst: readonly T[];
  private readonly closed: WritableSignal<readonly T[]>;

  protected constructor(storageKey: string, groups: readonly T[], closedAtFirst: readonly T[]) {
    this.storageKey = storageKey;
    this.groups = groups;
    this.closedAtFirst = closedAtFirst;
    this.closed = signal(this.read());
    const listener = (event: StorageEvent): void => {
      if (event.key === this.storageKey)
        this.closed.set(this.read());
    };
    globalThis.addEventListener("storage", listener);
    inject(DestroyRef).onDestroy(() => globalThis.removeEventListener("storage", listener));
  }

  public isOpen(group: T): boolean {
    return !this.closed().includes(group);
  }

  public toggle(group: T): void {
    this.closed.set(this.isOpen(group) ? [...this.closed(), group] : this.closed().filter(t => t !== group));
    try {
      globalThis.localStorage.setItem(this.storageKey, JSON.stringify(this.closed()));
    }
    catch {
      return;
    }
  }

  private read(): readonly T[] {
    let value: unknown;
    try {
      value = JSON.parse(globalThis.localStorage.getItem(this.storageKey) ?? "null");
    }
    catch {
      return this.closedAtFirst;
    }
    return Array.isArray(value) ? this.groups.filter(t => value.includes(t)) : this.closedAtFirst;
  }
}
