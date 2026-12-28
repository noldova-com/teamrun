/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type Provider, type ProviderRemovalEffect, ProviderUse } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { ProviderRemovalLine } from "../models/provider-removal-line";
import type { ChatStoreService } from "./chat-store.service";
import type { ProviderRows } from "./provider-rows";

export class ProviderRemovalLines {
  private readonly store: ChatStoreService;
  private readonly rows: ProviderRows;

  public constructor(store: ChatStoreService, rows: ProviderRows) {
    this.store = store;
    this.rows = rows;
  }

  public linesOf(removed: Provider, effects: readonly ProviderRemovalEffect[]): readonly ProviderRemovalLine[] {
    const lines: ProviderRemovalLine[] = [];
    for (const use of Object.values(ProviderUse)) {
      const names = new Map<string | null, string[]>();
      for (const effect of effects.filter(t => t.use === use)) {
        const name = this.store.teammates().find(t => t.id === effect.teammateId)?.name;
        const next = this.labelOf(effect.goesOnWith?.providerId ?? null, removed);
        if (!Object.isUndefined(name))
          names.set(next, [...names.get(next) ?? [], name]);
      }
      lines.push(...[...names].map(([next, named]) => new ProviderRemovalLine(use, named, next)));
    }
    return lines;
  }

  private labelOf(providerId: string | null, removed: Provider): string | null {
    const provider = this.store.providers().find(t => t.id === providerId);
    if (Object.isUndefined(provider))
      return null;
    return provider.kind === removed.kind ? provider.label : Resources.formatProviderChoice(this.rows.kindNameOf(provider.kind), provider.label);
  }
}
