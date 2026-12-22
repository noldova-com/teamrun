/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { IPullRequestTimer } from "../../src/app/interfaces/i-pull-request-timer";

export class ManualPullRequestTimer implements IPullRequestTimer {
  public time: number = 1_000_000;
  public focused: boolean = true;
  public hidden: boolean = false;
  public readonly waits: number[] = [];
  private readonly ticks: Map<number, () => void> = new Map();
  private readonly listeners: Set<() => void> = new Set();
  private readonly hiddenListeners: Set<() => void> = new Set();
  private readonly backListeners: Set<() => void> = new Set();
  private next: number = 0;

  public now(): number {
    return this.time;
  }

  public isFocused(): boolean {
    return this.focused;
  }

  public isHidden(): boolean {
    return this.hidden;
  }

  public onShown(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public onHidden(listener: () => void): () => void {
    this.hiddenListeners.add(listener);
    return () => this.hiddenListeners.delete(listener);
  }

  public onBack(listener: () => void): () => void {
    this.backListeners.add(listener);
    return () => this.backListeners.delete(listener);
  }

  public comeBack(): void {
    for (const listener of this.backListeners)
      listener();
  }

  public hide(): void {
    this.hidden = true;
    for (const listener of this.hiddenListeners)
      listener();
  }

  public show(): void {
    this.hidden = false;
    for (const listener of this.listeners)
      listener();
  }

  public after(milliseconds: number, tick: () => void): () => void {
    const id = this.next++;
    this.waits.push(milliseconds);
    this.ticks.set(id, tick);
    return () => this.ticks.delete(id);
  }

  public get pending(): number {
    return this.ticks.size;
  }

  public fire(): void {
    const ticks = [...this.ticks.values()];
    this.ticks.clear();
    for (const tick of ticks)
      tick();
  }

  public fireFirst(): void {
    this.fireOne([...this.ticks.keys()][0]);
  }

  public fireLast(): void {
    this.fireOne([...this.ticks.keys()].at(-1));
  }

  private fireOne(id: number | undefined): void {
    const tick = Object.isUndefined(id) ? undefined : this.ticks.get(id);
    if (Object.isUndefined(id) || Object.isUndefined(tick))
      return;
    this.ticks.delete(id);
    tick();
  }
}
