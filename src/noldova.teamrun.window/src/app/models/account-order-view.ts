/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { AccountOrder, Provider } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";

export class AccountOrderView {
  public readonly order: AccountOrder;
  public readonly line: string | null;
  private readonly now: Provider | null;
  private readonly next: Provider | null;
  private readonly stops: ReadonlyMap<string, string>;
  private readonly resets: ReadonlyMap<string, string>;
  private readonly notes: ReadonlyMap<string, string>;

  public constructor(order: AccountOrder, line: string | null, now: Provider | null, next: Provider | null, stops: ReadonlyMap<string, string>,
    resets: ReadonlyMap<string, string>, notes: ReadonlyMap<string, string>) {
    this.order = order;
    this.line = line;
    this.now = now;
    this.next = next;
    this.stops = stops;
    this.resets = resets;
    this.notes = notes;
  }

  public chipOf(providerId: string): string | null {
    if (!this.order.enabled)
      return null;
    if (this.order.leftOut.includes(providerId))
      return Resources.accountLeftOutLabel;
    return providerId === this.now?.id ? Resources.accountInUseLabel : providerId === this.next?.id ? Resources.accountNextLabel : null;
  }

  public resetOf(providerId: string): string | null {
    return this.order.enabled ? this.resets.get(providerId) ?? null : null;
  }

  public noteOf(providerId: string): string | null {
    return this.order.enabled ? this.notes.get(providerId) ?? null : null;
  }

  public isInUse(providerId: string): boolean {
    return this.order.enabled && providerId === this.now?.id;
  }

  public offersUse(providerId: string): boolean {
    return this.order.accounts.length > 1 && !this.isInUse(providerId);
  }

  public stopOf(providerId: string): string | null {
    return this.stops.get(providerId) ?? null;
  }

  public isLeftOut(providerId: string): boolean {
    return this.order.leftOut.includes(providerId);
  }
}
