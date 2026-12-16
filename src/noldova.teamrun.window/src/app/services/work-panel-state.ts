/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Signal, signal, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import type { IWindowPartContext } from "@noldova/desktop.window";

import { WorkScope } from "../enums/work-scope";
import type { WorkGroup } from "../models/work-group";

export class WorkPanelState {
  private static readonly states: WeakMap<IWindowPartContext, WorkPanelState> = new WeakMap();

  private readonly choices: WritableSignal<ReadonlyMap<string, boolean>> = signal(new Map());
  private readonly failed: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly scopeSignal: WritableSignal<WorkScope> = signal(WorkScope.ThisChat);

  public readonly scope: Signal<WorkScope> = this.scopeSignal.asReadonly();

  public static of(context: IWindowPartContext): WorkPanelState {
    const known = WorkPanelState.states.get(context);
    if (!Object.isUndefined(known))
      return known;
    const state = new WorkPanelState();
    WorkPanelState.states.set(context, state);
    return state;
  }

  public choose(scope: WorkScope): void {
    this.scopeSignal.set(scope);
  }

  public isOpen(group: WorkGroup): boolean {
    return this.choices().get(group.key) ?? (this.scope() === WorkScope.ThisChat || group.failing > 0 || this.failed().has(group.key));
  }

  public toggle(group: WorkGroup): void {
    const isOpen = this.isOpen(group);
    this.choices.update(t => new Map(t).set(group.key, !isOpen));
  }

  public noteFailing(groups: readonly WorkGroup[]): void {
    const failing = groups.filter(t => t.failing > 0).map(t => t.key);
    if (failing.some(t => !this.failed().has(t)))
      this.failed.update(t => new Set([...t, ...failing]));
  }
}
