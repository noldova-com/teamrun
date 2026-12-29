/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { JsonReader } from "@noldova/context.json";
import { AccountOrder, ErrorCode, type Provider, Resources as ProtocolResources, type Teammate } from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import type { IProvidersService } from "../../interfaces/i-providers.service.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";

export class AccountOrders {
  private readonly context: DatabaseContext;
  private readonly providers: IProvidersService;
  private readonly readsLimits: (provider: Provider) => boolean;
  private readonly offersAsync: (provider: Provider, model: string, transaction?: SqlTransaction) => Promise<boolean>;

  public constructor(context: DatabaseContext, providers: IProvidersService, readsLimits: (provider: Provider) => boolean,
    offersAsync: (provider: Provider, model: string, transaction?: SqlTransaction) => Promise<boolean>) {
    this.context = context;
    this.providers = providers;
    this.readsLimits = readsLimits;
    this.offersAsync = offersAsync;
  }

  public async listAsync(transaction?: SqlTransaction, removedId: string | null = null): Promise<readonly AccountOrder[]> {
    const rows = await (transaction ?? this.context.database.connection).queryAsync(new SqlQuery(Resources.selectAccountOrders));
    if (rows.length === 0)
      return [];
    const providers = await this.providers.listAsync(transaction);
    return rows.map(t => AccountOrder.fromReader(JsonReader.parse(t.readString(Resources.jsonColumn))))
      .map(t => this.fit(t, providers.filter(u => u.kind === t.kind && u.id !== removedId)));
  }

  public async followedByAsync(teammate: Teammate, transaction?: SqlTransaction, removedId: string | null = null): Promise<AccountOrder | null> {
    return (await this.listAsync(transaction, removedId)).find(t => t.isFollowedBy(teammate)) ?? null;
  }

  public async followingAsync(teammate: Teammate, transaction?: SqlTransaction, removedId: string | null = null): Promise<Teammate> {
    const order = await this.followedByAsync(teammate, transaction, removedId);
    if (Object.isNull(order))
      return teammate;
    const accounts = (await this.providers.listAsync(transaction)).filter(t => order.accounts.includes(t.id));
    const lacking: string[] = [];
    if (!Object.isNull(teammate.model))
      for (const provider of accounts)
        if (!await this.offersAsync(provider, teammate.model, transaction))
          lacking.push(provider.id);
    return teammate.inOrder(order, this.unreadOf(accounts), lacking);
  }

  private fit(order: AccountOrder, providers: readonly Provider[]): AccountOrder {
    return order.fittedTo(providers.map(t => t.id), this.unreadOf(providers));
  }

  private unreadOf(providers: readonly Provider[]): readonly string[] {
    return providers.filter(t => !this.readsLimits(t)).map(t => t.id);
  }

  public async removeAsync(provider: Provider, transaction: SqlTransaction): Promise<void> {
    for (const order of (await this.listAsync(transaction, provider.id)).filter(t => t.kind === provider.kind))
      await this.writeAsync(order, transaction);
  }

  public async saveAsync(asked: AccountOrder): Promise<AccountOrder> {
    return this.context.database.connection.runInTransactionAsync(async transaction => {
      const providers = (await this.providers.listAsync(transaction)).filter(t => t.kind === asked.kind);
      const kept = (await this.listAsync(transaction)).find(t => t.kind === asked.kind)?.inUse ?? null;
      return this.writeAsync(this.fit(asked.with({ inUse: kept }), providers), transaction);
    });
  }

  public async useAsync(providerId: string): Promise<AccountOrder> {
    return this.context.database.connection.runInTransactionAsync(async transaction => {
      const order = (await this.listAsync(transaction)).find(t => t.enabled && t.accounts.includes(providerId));
      if (Object.isUndefined(order))
        throw new ServiceException(ErrorCode.InvalidParams, Resources.accountNotInOrder, [ProtocolResources.providerIdField]);
      return this.writeAsync(order.with({ inUse: providerId }), transaction);
    });
  }

  public async moveOnAsync(kind: string, from: string | null, to: string): Promise<boolean> {
    return this.context.database.connection.runInTransactionAsync(async transaction => {
      const order = (await this.listAsync(transaction)).find(t => t.kind === kind && t.enabled);
      if (Object.isUndefined(order) || order.inUse !== from || !order.accounts.includes(to))
        return false;
      await this.writeAsync(order.with({ inUse: to }), transaction);
      return true;
    });
  }

  private async writeAsync(order: AccountOrder, transaction: SqlTransaction): Promise<AccountOrder> {
    await transaction.executeAsync(new SqlQuery(Resources.saveAccountOrder, [order.kind, JSON.stringify(order.toJson())]));
    return order;
  }
}
