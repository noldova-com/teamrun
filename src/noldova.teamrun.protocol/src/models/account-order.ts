/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../resources.js";
import type { Provider } from "./provider.js";
import type { TeammateFallback } from "./teammate-fallback.js";
import type { Teammate } from "./teammate.js";

export class AccountOrder {
  public readonly kind: string;
  public readonly enabled: boolean;
  public readonly providerIds: readonly string[];
  public readonly leftOut: readonly string[];
  public readonly resetsSoonestFirst: boolean;
  public readonly inUse: string | null;

  public constructor(kind: string, enabled: boolean, providerIds: readonly string[], leftOut: readonly string[] = [], resetsSoonestFirst: boolean = true,
    inUse: string | null = null) {
    ArgumentException.throwIfNullOrWhitespace(kind, Resources.kindField);
    for (const id of providerIds)
      ArgumentException.throwIfNullOrWhitespace(id, Resources.providerIdsField);

    this.kind = kind;
    this.enabled = enabled;
    this.providerIds = [...new Set(providerIds)];
    this.leftOut = this.providerIds.filter(t => leftOut.includes(t));
    this.resetsSoonestFirst = resetsSoonestFirst;
    this.inUse = inUse;
  }

  public get accounts(): readonly string[] {
    return this.providerIds.filter(t => !this.leftOut.includes(t));
  }

  public static fromJson(value: unknown, path?: string): AccountOrder {
    return AccountOrder.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): AccountOrder {
    return new AccountOrder(reader.readNonBlankString(Resources.kindField), reader.readBoolean(Resources.enabledField),
      reader.readStringArray(Resources.providerIdsField), reader.readStringArray(Resources.leftOutField), reader.readBoolean(Resources.resetsSoonestFirstField),
      reader.readNullableString(Resources.inUseField));
  }

  public static sort(providers: readonly Provider[], orders: readonly AccountOrder[]): readonly Provider[] {
    return orders.filter(t => t.enabled).reduce<readonly Provider[]>((sorted, order) => {
      const own = sorted.filter(t => t.kind === order.kind).toSorted((a, b) => order.placeOf(a.id) - order.placeOf(b.id));
      return sorted.flatMap(t => t.kind === order.kind ? own.splice(0, 1) : [t]);
    }, providers);
  }

  public isFollowedBy(teammate: Teammate): boolean {
    const accounts = this.accounts;
    return this.enabled && accounts.length > 1 && Object.isNull(teammate.ownEntry) && accounts.includes(teammate.providerId);
  }

  public after(providerId: string): readonly string[] {
    const at = this.accounts.indexOf(providerId);
    return [...this.accounts.slice(at + 1), ...this.accounts.slice(0, Math.max(at, 0))];
  }

  public with(changes: Partial<Pick<AccountOrder, "enabled" | "providerIds" | "leftOut" | "resetsSoonestFirst" | "inUse">>): AccountOrder {
    const next = { ...this.toFields(), ...changes };
    return new AccountOrder(this.kind, next.enabled, next.providerIds, next.leftOut, next.resetsSoonestFirst, next.inUse);
  }

  public passedOverBy(teammate: Teammate, unread: readonly string[], lacking: readonly string[]): readonly string[] {
    const chosen = teammate.worksOnChosen ? teammate.worksOn?.providerId : null;
    return this.accounts.filter(t => t !== chosen && (t !== this.inUse && unread.includes(t) || t !== teammate.providerId && lacking.includes(t)));
  }

  public accountFor(worksOn: TeammateFallback | null, passedOver: readonly string[]): string | null {
    const isKept = !Object.isNull(worksOn) && !Object.isNull(this.inUse) && passedOver.includes(this.inUse)
      && this.accounts.includes(worksOn.providerId) && !passedOver.includes(worksOn.providerId);
    return isKept ? worksOn.providerId : this.inUse;
  }

  public fittedTo(providerIds: readonly string[], unread: readonly string[] = []): AccountOrder {
    const added = providerIds.filter(t => !this.providerIds.includes(t));
    const kept = this.providerIds.filter(t => providerIds.includes(t));
    const leftOut = this.enabled ? [...this.leftOut, ...added] : this.leftOut;
    const accounts = [...kept, ...added].filter(t => !leftOut.includes(t));
    const at = this.providerIds.findIndex(t => t === this.inUse);
    const round = [...this.providerIds.slice(Math.max(at, 0)), ...this.providerIds.slice(0, Math.max(at, 0))];
    const inUse = round.find(t => accounts.includes(t) && (t === this.inUse || !unread.includes(t))) ?? accounts.find(t => !unread.includes(t)) ?? null;
    return new AccountOrder(this.kind, this.enabled, [...kept, ...added], leftOut, this.resetsSoonestFirst, inUse);
  }

  public toJson(): JsonObject {
    return {
      [Resources.kindField]: this.kind,
      [Resources.enabledField]: this.enabled,
      [Resources.providerIdsField]: [...this.providerIds],
      [Resources.leftOutField]: [...this.leftOut],
      [Resources.resetsSoonestFirstField]: this.resetsSoonestFirst,
      [Resources.inUseField]: this.inUse
    };
  }

  private placeOf(providerId: string): number {
    const at = this.providerIds.indexOf(providerId);
    return at < 0 ? this.providerIds.length : at;
  }

  private toFields(): Pick<AccountOrder, "enabled" | "providerIds" | "leftOut" | "resetsSoonestFirst" | "inUse"> {
    return { enabled: this.enabled, providerIds: this.providerIds, leftOut: this.leftOut, resetsSoonestFirst: this.resetsSoonestFirst, inUse: this.inUse };
  }
}
