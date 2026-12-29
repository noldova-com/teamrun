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

  public constructor(context: DatabaseContext, providers: IProvidersService) {
    this.context = context;
    this.providers = providers;
  }

  public async listAsync(transaction?: SqlTransaction, removedId: string | null = null): Promise<readonly AccountOrder[]> {
    const rows = await (transaction ?? this.context.database.connection).queryAsync(new SqlQuery(Resources.selectAccountOrders));
    if (rows.length === 0)
      return [];
    const providers = await this.providers.listAsync(transaction);
    return rows.map(t => AccountOrder.fromReader(JsonReader.parse(t.readString(Resources.jsonColumn))))
      .map(t => t.fittedTo(providers.filter(u => u.kind === t.kind && u.id !== removedId).map(u => u.id)));
  }

  public async followedByAsync(teammate: Teammate, transaction?: SqlTransaction, removedId: string | null = null): Promise<AccountOrder | null> {
    return (await this.listAsync(transaction, removedId)).find(t => t.isFollowedBy(teammate)) ?? null;
  }

  public async followingAsync(teammate: Teammate, transaction?: SqlTransaction, removedId: string | null = null): Promise<Teammate> {
    return teammate.inOrder(await this.followedByAsync(teammate, transaction, removedId));
  }

  public async removeAsync(provider: Provider, transaction: SqlTransaction): Promise<void> {
    for (const order of (await this.listAsync(transaction, provider.id)).filter(t => t.kind === provider.kind))
      await this.writeAsync(order, transaction);
  }

  public async saveAsync(asked: AccountOrder): Promise<AccountOrder> {
    return this.context.database.connection.runInTransactionAsync(async transaction => {
      const ids = (await this.providers.listAsync(transaction)).filter(t => t.kind === asked.kind).map(t => t.id);
      const kept = (await this.listAsync(transaction)).find(t => t.kind === asked.kind)?.inUse ?? null;
      return this.writeAsync(asked.with({ inUse: kept }).fittedTo(ids), transaction);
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
