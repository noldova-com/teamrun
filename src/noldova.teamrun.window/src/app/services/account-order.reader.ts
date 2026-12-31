/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { AccountOrder, type Provider, SustainOrder, TeammateFallback } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { AccountOrderView } from "../models/account-order-view";
import { AccountUse } from "../models/account-use";
import type { ChatStoreService } from "./chat-store.service";
import { ClockService } from "./clock.service";
import type { FormatterService } from "./formatter.service";
import type { UsageFormatterService } from "./usage-formatter.service";

export class AccountOrderReader {
  private readonly store: ChatStoreService;
  private readonly usage: UsageFormatterService;
  private readonly formatter: FormatterService;
  private readonly clock: ClockService;

  public constructor(store: ChatStoreService, usage: UsageFormatterService, formatter: FormatterService, clock: ClockService = new ClockService()) {
    this.store = store;
    this.usage = usage;
    this.formatter = formatter;
    this.clock = clock;
  }

  public read(kind: string, name: string): AccountOrderView | null {
    const providers = this.store.providers().filter(t => t.kind === kind);
    const order = this.store.accountOrders().find(t => t.kind === kind) ?? new AccountOrder(kind, false,
      providers.filter(t => this.store.readsLimits(t)).map(t => t.id));
    if (!order.enabled && providers.filter(t => t.enabled && this.store.readsLimits(t)).length < 2)
      return null;
    const isShort = order.accounts.length < 2;
    const uses = order.accounts.flatMap(t => providers.filter(u => u.id === t))
      .map(t => new AccountUse(t, this.store.planUsageOf(t.kind, t.id, null), new TeammateFallback(t.id), null));
    const stops = new Map(uses.flatMap(t => {
      const stop = this.stopOf(t);
      return Object.isNull(stop) ? [] : [[t.provider.id, stop] as const];
    }));
    const now = this.clock.now();
    const [first, ...others] = uses
      .map(t => t.sustainEntry(!stops.has(t.provider.id) && (t.provider.id === order.inUse || this.store.readsLimits(t.provider)), now));
    const sorted = isShort || Object.isUndefined(first) ? null : new SustainOrder(first, others, null, order.resetsSoonestFirst);
    const current = uses.find(t => t.provider.id === order.inUse)?.account ?? null;
    const [using, next] = (sorted?.leftFrom(current) ?? []).flatMap(t => providers.filter(u => u.id === t.entry.providerId));
    const resets = uses.flatMap(t => {
      const text = Object.isNull(t.usage) || t.usage.usedUp ? null : this.usage.resetTimes(t.usage);
      return Object.isNull(text) ? [] : [[t.provider.id, text] as const];
    });
    const line = isShort ? Resources.formatShortAccountOrder(name) : Resources.formatAccountOrder(name, using?.label ?? null, next?.label ?? null);
    return new AccountOrderView(order, order.enabled ? line : null, using ?? null, next ?? null, stops, new Map(resets),
      new Map(uses.flatMap(t => this.noteOf(order, t.provider))));
  }

  private stopOf(use: AccountUse): string | null {
    const reason = this.store.providerStopReason(use.provider.id);
    if (!Object.isNull(reason))
      return Resources.formatStopReason(reason, use.provider.label);
    return use.hasRoom ? null : Resources.accountUsedUpHint;
  }

  private noteOf(order: AccountOrder, provider: Provider): readonly (readonly [string, string])[] {
    if (!this.store.readsLimits(provider))
      return [[provider.id, Resources.accountLimitsUnreadNote]];
    const lacking = this.store.teammates().filter(t => t.providerId !== provider.id && order.isFollowedBy(t) && this.store.lacksModel(provider, t.model));
    const names = new Set(lacking.map(t => this.formatter.teammateModel(t, this.store.providers(), this.store.kinds(),
      this.store.modelCatalogs.loadedOf(provider.kind, t.providerId))));
    return names.size === 0 ? [] : [[provider.id, Resources.formatModelsNotOffered([...names].toSorted())]];
  }
}
