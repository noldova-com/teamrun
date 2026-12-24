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
import { TaskGroup } from "../enums/task-group";

@Injectable({ providedIn: "root" })
export class TaskGroupFoldsService {
  private readonly closed: WritableSignal<readonly TaskGroup[]> = signal(TaskGroupFoldsService.read());

  public constructor() {
    const listener = (event: StorageEvent): void => {
      if (event.key === Resources.closedTaskGroupsStorageKey)
        this.closed.set(TaskGroupFoldsService.read());
    };
    globalThis.addEventListener("storage", listener);
    inject(DestroyRef).onDestroy(() => globalThis.removeEventListener("storage", listener));
  }

  public isOpen(group: TaskGroup): boolean {
    return !this.closed().includes(group);
  }

  public toggle(group: TaskGroup): void {
    this.closed.set(this.isOpen(group) ? [...this.closed(), group] : this.closed().filter(t => t !== group));
    try {
      globalThis.localStorage.setItem(Resources.closedTaskGroupsStorageKey, JSON.stringify(this.closed()));
    }
    catch {
      return;
    }
  }

  private static read(): readonly TaskGroup[] {
    let value: unknown;
    try {
      value = JSON.parse(globalThis.localStorage.getItem(Resources.closedTaskGroupsStorageKey) ?? "[]");
    }
    catch {
      return [];
    }
    return Array.isArray(value) ? Object.values(TaskGroup).filter(t => value.includes(t)) : [];
  }
}
