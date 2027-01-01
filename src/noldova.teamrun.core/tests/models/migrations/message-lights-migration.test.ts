/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MigrationBuilder } from "@noldova/context.data.sql";
import { SQLiteDialect } from "@noldova/context.data.sql.sqlite";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { MessageLightsMigration, Resources } from "@noldova/teamrun.core";

@TestClass
export class MessageLightsMigrationTests {
  @TestMethod
  public createsTheTableAndTheTriggersThatKeepItTrue(): void {
    const migration = new MessageLightsMigration();
    const builder = new MigrationBuilder();

    migration.apply(builder);

    const statements = builder.toOperations().map(t => t.render(new SQLiteDialect()));
    const names = statements.map(t => t.replace("UNIQUE ", String.empty).split(" ")[2]);
    Assert.areEqual("20270101020000_MessageLights", migration.id);
    Assert.areEqual(JSON.stringify(Resources.createMessageLights), JSON.stringify(statements));
    Assert.areEqual("messageLights,UX_messageLights_messageId,IX_messageLights_chatId_sequence_format,messageLightsUpdate,messageLightsInsert,"
      + "messageLightsDelete,messageLightsStepInsert,messageLightsStepUpdate,messageLightsStepDelete", names.join());
  }
}
