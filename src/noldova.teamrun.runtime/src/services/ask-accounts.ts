/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { ChatEngine, ProviderKindRegistry } from "@noldova/teamrun.core";
import type { AccountOrder, Provider, Teammate } from "@noldova/teamrun.protocol";
import { ClaudeAdapter, LocalAdapter, PiAdapter } from "@noldova/teamrun.providers";

import { Resources } from "../resources.js";

export class AskAccounts {
  private readonly engine: ChatEngine;

  public constructor(engine: ChatEngine) {
    this.engine = engine;
  }

  public listAsync(): Promise<readonly AccountOrder[]> {
    return this.engine.listAccountOrdersAsync();
  }

  public static selectedId(orders: readonly AccountOrder[], id: string, teammate: Teammate | null): string {
    const order = orders.find(t => t.enabled && t.accounts.length > 1 && t.accounts.includes(id));
    if (Object.isUndefined(order))
      return id;
    if (Object.isNull(teammate))
      return order.inUse ?? id;
    if (!order.isFollowedBy(teammate))
      return id;
    const chosen = teammate.inOrder(order).worksOn;
    return !Object.isNull(chosen) && order.accounts.includes(chosen.providerId) ? chosen.providerId : id;
  }

  public static isPrivate(provider: Provider, value: string): boolean {
    const user = provider.identity?.userName;
    return Resources.privateAskValue.test(value) || (!Object.isUndefined(user) && user.length > 0 && value.toLowerCase().includes(user.toLowerCase()));
  }

  public static adapterOf(registry: ProviderKindRegistry, provider: Provider): ClaudeAdapter | LocalAdapter | PiAdapter | null {
    if (!provider.enabled || !registry.has(provider.kind))
      return null;
    const adapter = registry.get(provider.kind);
    return adapter instanceof ClaudeAdapter || adapter instanceof LocalAdapter || adapter instanceof PiAdapter ? adapter : null;
  }
}
