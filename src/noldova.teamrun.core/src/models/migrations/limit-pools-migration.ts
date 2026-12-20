/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type MigrationBuilder, SqlMigration } from "@noldova/context.data.sql";

import { Resources } from "../../resources.js";

export class LimitPoolsMigration extends SqlMigration {
  public constructor() {
    super(Resources.limitPoolsMigrationId);
  }

  public override apply(builder: MigrationBuilder): void {
    builder.executeSql(Resources.setAccountLimitsAside);
    builder.createTable<{ readonly providerId: string; readonly pool: string; readonly seenAt: string; readonly resetsAt: string }>(Resources.accountLimitsTable,
      table => {
        table.addColumn(t => t.providerId, Resources.textColumnType);
        table.addColumn(t => t.pool, Resources.textColumnType);
        table.addColumn(t => t.seenAt, Resources.textColumnType);
        table.addColumn(t => t.resetsAt, Resources.textColumnType).makeNullable();
      },
      constraints => constraints.addPrimaryKey(t => t.providerId, t => t.pool));
    builder.executeSql(Resources.keepAccountLimits);
    builder.executeSql(Resources.dropFormerAccountLimits);
    builder.executeSql(Resources.dropSustainAttempts);
    builder.createTable<{ readonly chainId: string; readonly teammateId: string; readonly providerId: string; readonly pool: string; readonly chatId: string;
      readonly reason: string }>(Resources.sustainAttemptsTable,
      table => {
        table.addColumn(t => t.chainId, Resources.textColumnType);
        table.addColumn(t => t.teammateId, Resources.textColumnType);
        table.addColumn(t => t.providerId, Resources.textColumnType);
        table.addColumn(t => t.pool, Resources.textColumnType);
        table.addColumn(t => t.chatId, Resources.textColumnType);
        table.addColumn(t => t.reason, Resources.textColumnType);
      },
      constraints => constraints.addPrimaryKey(t => t.chainId, t => t.teammateId, t => t.providerId, t => t.pool)
        .addForeignKey<{ readonly id: string }>(t => t.chatId, Resources.chatsTable, t => t.id));
    builder.createIndex<{ readonly chatId: string }>(Resources.sustainAttemptsTable, t => t.chatId);
  }
}
