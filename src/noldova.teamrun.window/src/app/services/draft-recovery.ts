/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { IWindowPartContext } from "@noldova/desktop.window";

import { DraftNotSavedException } from "../exceptions/draft-not-saved.exception";
import type { ILeftoverDrafts } from "../interfaces/i-leftover-drafts";
import { EngineResync } from "./engine-resync";

export class DraftRecovery {
  private static readonly recoveries: WeakMap<IWindowPartContext, DraftRecovery> = new WeakMap();

  private readonly context: IWindowPartContext;
  private readonly leftovers: Set<ILeftoverDrafts> = new Set();
  private readonly watchers: Set<(conversationId: string) => void> = new Set();
  private releases: (() => void)[] = [];

  private constructor(context: IWindowPartContext) {
    this.context = context;
  }

  public static of(context: IWindowPartContext): DraftRecovery {
    const found = DraftRecovery.recoveries.get(context) ?? new DraftRecovery(context);
    DraftRecovery.recoveries.set(context, found);
    return found;
  }

  public onChanged(watcher: (conversationId: string) => void): () => void {
    this.watchers.add(watcher);
    return () => void this.watchers.delete(watcher);
  }

  public announce(conversationId: string): void {
    for (const watcher of this.watchers)
      watcher(conversationId);
  }

  public keep(drafts: ILeftoverDrafts): void {
    this.leftovers.add(drafts);
    if (this.releases.length === 0)
      this.releases = [this.context.registerSave(() => this.saveAsync()), EngineResync.on(this.context, () => void this.flushAsync())];
    void this.flushAsync();
  }

  public async flushAsync(): Promise<boolean> {
    const saved = await Promise.all([...this.leftovers].map(t => this.flushOneAsync(t)));
    if (this.leftovers.size === 0)
      for (const release of this.releases.splice(0))
        release();
    return saved.every(t => t);
  }

  private async flushOneAsync(drafts: ILeftoverDrafts): Promise<boolean> {
    let isKept = false;
    try {
      const isSaved = await drafts.flush();
      isKept = drafts.isHolding;
      return isSaved;
    }
    finally {
      if (!isKept)
        this.leftovers.delete(drafts);
    }
  }

  private async saveAsync(): Promise<void> {
    if (!await this.flushAsync())
      throw new DraftNotSavedException();
  }
}
