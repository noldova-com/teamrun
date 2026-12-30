/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject } from "@noldova/context.json";
import type { ChatEngine, ProviderKindRegistry, UsageLimit } from "@noldova/teamrun.core";
import type { AccountOrder, Provider, Teammate } from "@noldova/teamrun.protocol";
import { ClaudeAdapter, LocalAdapter, PiAdapter } from "@noldova/teamrun.providers";

import { Resources } from "../resources.js";
import type { AskCatalogs } from "./ask-catalogs.js";

export class AskAccounts {
  private readonly engine: ChatEngine;
  private readonly catalogs: AskCatalogs;

  public constructor(engine: ChatEngine, catalogs: AskCatalogs) {
    this.catalogs = catalogs;
    this.engine = engine;
  }

  public listAsync(): Promise<readonly AccountOrder[]> {
    return this.engine.listAccountOrdersAsync();
  }

  public limitAsync(id: string, model: string | null): Promise<UsageLimit | null> {
    return this.engine.questionLimitAsync(id, model);
  }

  public async selectedIdAsync(orders: readonly AccountOrder[], id: string, teammate: Teammate | null, model: string | null,
    known?: ReadonlyMap<string, JsonObject[]>): Promise<string> {
    const order = orders.find(t => Object.isNull(teammate) ? t.enabled && t.accounts.length > 1 && t.accounts.includes(id) : t.isFollowedBy(teammate));
    if (Object.isUndefined(order))
      return id;
    if (teammate?.worksOnChosen)
      return order.accounts.find(t => t === teammate.worksOn?.providerId) ?? id;
    const saved = known ?? await this.catalogs.readAsync();
    const lacking = Object.isNull(model) ? [] : order.accounts.filter(t => saved.get(t)?.some(u => u["id"] === model) === false);
    return await this.engine.questionAccountAsync(order, id, model, lacking) ?? order.inUse ?? id;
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
