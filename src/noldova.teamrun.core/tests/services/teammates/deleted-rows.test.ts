/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { join } from "node:path";

import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { IssueAddress, IssueRecorder, Resources } from "@noldova/teamrun.core";
import {
  ChatIdParams, type Message, OrganizationParent, PullRequestTextParams, type Teammate, TeammateIdParams, TeammateIssueList, TeammatePlaceParams
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { PushRecording } from "../../fixtures/push-recording.fixture.js";
import { PushedClone } from "../../fixtures/pushed-clone.fixture.js";

@TestClass
export class DeletedRowsTests {
  private static readonly unreached: readonly string[] = [
    "__migrations", "accountLimits", "accountOrders", "acpAgents", "apiKeys", "automationRuns", "automations", "departments", "earlierIssues", "earlierPushes",
    "instructionEdits", "keptReplies", "messageText_config", "organizations", "owedComparisons", "owedReclaims", "owedRemovals", "projects", "providerUpdates", "providers",
    "removedApiKeyDigests", "seenPrivateFolders", "sharedMcpServers", "spaceMoves", "trustedCommands"
  ];
  private static readonly kept: readonly string[] = [
    "__changes 0,'Approval','approvals-1','Delete','{\"id\":\"approvals-1\"}','time'",
    "__changes 0,'Chat','id','Delete','{\"id\":\"id\"}','time'",
    "__changes 0,'ChatMember','[\"id\",\"id\"]','Delete','{\"id\":\"[\\\"id\\\",\\\"id\\\"]\"}','time'",
    "__changes 0,'Message','id','Delete','{\"id\":\"id\"}','time'",
    "__changes 0,'Preference','usedTeammates','Update','[\"id\",\"id\"]','time'",
    "__changes 0,'Teammate','id','Delete','{\"id\":\"id\"}','time'",
    "__changes 0,'TeammatePlacement','my-organization/id','Delete','{\"id\":\"my-organization/id\"}','time'",
    "issueDecisions '[\"github.com\",\"noldova-com/app\",7341]',NULL,'github.com','noldova-com/app',7341,'time'",
    "messageText_config 'usermerge',0",
    "messageText_data 1,X'size'",
    "messageText_data 10,X'size'",
    "owedPushes 'id'",
    "owedRemovals 'ChatFolder','id'",
    "owedRemovals 'Pages','id'",
    "owedRemovals 'Scratch','id'",
    "preferences 'usedTeammates','[\"id\",\"id\"]','time'",
    "sqlite_sequence '__changes',0"
  ];

  @TestMethod
  public async keepsNothingOfADeletedChatAndItsTeammateInAnyTable(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const issues = new IssueRecorder(host.context, host.messages, host.events, host.log);
    using _subscription = host.events.subscribe(issues);
    const project = await host.openProjectAsync();
    await PushRecording.teammateAsync(host, "Ann");
    const before = await DeletedRowsTests.rowsAsync(host);
    const chat = await host.createChatAsync(project);
    const bob = await PushRecording.teammateAsync(host, "Bob");
    await host.organization.placeAsync(new TeammatePlaceParams(Resources.defaultOrganizationId, bob.id, OrganizationParent.person, 0));
    const clone = new PushedClone(join(project.rootPath, "app"));
    const asked = `@Bob take #7341 ${"zebra ".repeat(1000)}`;
    const reply = await PushRecording.askAsync(host, chat, asked, bob, PushRecording.ended("git push origin zebra-7341", "a"),
      () => clone.push("zebra-7341", new Date().toISOString()));
    await PushRecording.recorderOf(host).recordAsync(reply);
    await issues.whenIdleAsync();
    for (const push of await host.context.issues.listUnreadPushesAsync(Date.now()))
      await host.context.issues.savePushTextAsync(push, ["Closes #7341"]);
    const opened = PushRecording.openedOf(8452, "zebra-7341");
    await PushRecording.matchAsync(host, "noldova-com/app", opened);
    const text = new PullRequestTextParams("github.com", "noldova-com/app", opened.head.url, PushedClone.commit, "Closes #7341");
    await host.context.issues.saveTextAsync(text, new Date().toISOString());
    const settled = new TeammateIssueList(await host.context.issues.listAsync());
    await host.context.issues.settleAsync(settled);
    await host.context.issues.giveAsync(new IssueAddress("github.com", "noldova-com/app", 7341), bob.id, new Date(Date.now() + 1000).toISOString());
    await DeletedRowsTests.fillAsync(host, before, bob, reply);
    const during = await DeletedRowsTests.rowsAsync(host);

    await host.chats.deleteAsync(new ChatIdParams(chat.id));
    await host.teammates.deleteAsync(new TeammateIdParams(bob.id));
    await host.context.issues.saveTextAsync(text, new Date().toISOString());
    await host.context.issues.settleAsync(settled);
    host.context.reclaimSpace();
    await host.context.whenReclaimedAsync();
    const filled = DeletedRowsTests.newOf(before, during);
    const left = DeletedRowsTests.newOf(before, await DeletedRowsTests.rowsAsync(host));

    Assert.areEqual(1, settled.issues.length);
    Assert.areEqual(DeletedRowsTests.unreached.join("\n"), [...during.keys()].filter(t => !filled.has(t)).join("\n"));
    Assert.areEqual(DeletedRowsTests.kept.join("\n"), DeletedRowsTests.shapesOf(left).join("\n"));
  }

  private static async fillAsync(host: CoreHost, before: ReadonlyMap<string, readonly string[]>, teammate: Teammate, reply: Message): Promise<void> {
    const ids = new Map([["chatId", reply.chatId], ["identity", reply.chatId], ["messageId", reply.id], ["teammateId", teammate.id]]);
    const filled = DeletedRowsTests.newOf(before, await DeletedRowsTests.rowsAsync(host));
    for (const table of [...before.keys()].filter(t => !filled.has(t))) {
      const columns = await host.context.database.connection.queryAsync(new SqlQuery("SELECT name, type FROM pragma_table_info(?)", [table]));
      const names = columns.map(t => t.readString("name"));
      if (table !== Resources.messageContentsTable && !names.some(t => ids.has(t)))
        continue;
      const values = columns.map(t => ids.get(t.readString("name")) ?? DeletedRowsTests.valueOf(table, t.readString("name"), t.readString("type")));
      const insert = `INSERT INTO "${table}" ("${names.join("\", \"")}") VALUES (${names.map(() => "?").join()})`;
      await host.context.database.connection.executeAsync(new SqlQuery(insert, values));
    }
  }

  private static valueOf(table: string, column: string, type: string): string | number {
    if (type === "INTEGER")
      return 1;
    if (column === "id")
      return `${table}-1`;
    return column === "json" ? "{}" : `${table}-zebra`;
  }

  private static async rowsAsync(host: CoreHost): Promise<ReadonlyMap<string, readonly string[]>> {
    const { connection } = host.context.database;
    const rows = new Map<string, readonly string[]>();
    for (const table of await connection.queryAsync(new SqlQuery("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name"))) {
      const name = table.readString("name");
      const columns = (await connection.queryAsync(new SqlQuery("SELECT name FROM pragma_table_info(?)", [name]))).map(t => `quote("${t.readString("name")}")`);
      rows.set(name, (await connection.queryAsync(new SqlQuery(`SELECT ${columns.join(" || ',' || ")} AS row FROM "${name}"`))).map(t => t.readString("row")));
    }
    return rows;
  }

  private static shapesOf(left: ReadonlyMap<string, readonly string[]>): readonly string[] {
    const shapes = [...left].flatMap(([table, rows]) => rows.map(row => {
      const shape = row.replaceAll(/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}/gu, "id").replaceAll(/\d{4}-\d\d-\d\dT[\d:.]+Z/gu, "time");
      return `${table} ${table === "messageText_data" ? shape.replace(/X'[\dA-F]*'/u, "X'size'") : shape.replace(/^\d+(?=,)|(?<=,)\d+$/gu, "0")}`;
    }));
    return [...new Set(shapes)].sort();
  }

  private static newOf(before: ReadonlyMap<string, readonly string[]>, rows: ReadonlyMap<string, readonly string[]>): ReadonlyMap<string, readonly string[]> {
    const added = new Map<string, readonly string[]>();
    for (const [table, all] of rows) {
      const found = all.filter(t => before.get(table)?.includes(t) !== true);
      if (found.length > 0)
        added.set(table, found);
    }
    return added;
  }
}
