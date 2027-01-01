/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { DataDirectory, MigrationException, ModuleDatabase } from "@noldova/desktop.runtime";
import { MigrationCatalog, Resources } from "@noldova/teamrun.core";
import { HostedMigrations, Pages } from "@noldova/teamrun.runtime";

import { MemoryModuleDatabase } from "../fixtures/memory-module-database.fixture.js";
import { RecordingOutput } from "../fixtures/recording-output.fixture.js";
import { TemporaryDirectory } from "../fixtures/temporary-directory.fixture.js";

@TestClass
export class HostedMigrationsTests {
  private static readonly selectFeed: string = "SELECT sequence || ':' || entityId || ':' || operation || ':' || payload AS change FROM __changes ORDER BY sequence";

  @TestMethod
  public carriesTheChatEnginesAndThePagesMigrationsInOrderUnderDesktopCoreIds(): void {
    Assert.areEqual(MigrationCatalog.all.length + Pages.migrations.length, HostedMigrations.all.length);
    Assert.areEqual([
      "20260908120000-initial", "20260915120000-teammates", "20261017120000-drafts", "20261018120000-approvalscopes", "20261018180000-forgottensessions",
      "20261023180000-preferences", "20261023200000-readingpositions", "20261023210000-providernames", "20261023220000-replycheckpoints",
      "20261024190000-projectlessconversations", "20261025120000-sharedmcpservers", "20261025200000-chattitles", "20261025210000-chatnames",
      "20261025230000-chatlayoutnames", "20261031220000-chatwakes", "20261102000000-backgroundtasks", "20261102180000-acpagents",
      "20261102190000-replyidentity", "20261103000000-waitingmessages", "20261107000000-runoutputs", "20261108000000-messagetext", "20261111000000-pages",
      "20261112000000-accountlimits", "20261112010000-sustainattempts", "20261112020000-sustainattemptreasons", "20261112030000-handoversummaries",
      "20261112040000-handoversummarykinds", "20261119120000-checkpointfolders", "20261120120000-departments", "20261121090000-organizationmessages",
      "20261122090000-teammatelastreplies", "20261123090000-teammateplacements", "20261124090000-organizationmessagesdrop", "20261124090000-organizations",
      "20261125090000-uniqueindexnames", "20261126090000-nodetypes", "20261205090000-clearedplans", "20261205130000-placementnameorder",
      "20261210090000-apikeys",
      "20261210210000-replypanelindexes",
      "20261211020000-organizationchattitles",
      "20261211150000-planrepliesindex",
      "20261212090000-createdpullrequests",
      "20261212100000-listedapprovalsindex",
      "20261212190000-removedapikeydigests",
      "20261212220000-nodetypecolors",
      "20261213090000-instructionedits",
      "20261213100000-owedreclaims",
      "20261213110000-coalescedchanges",
      "20261213120000-historyindexes",
      "20261213130000-pageteammates",
      "20261214110000-openreplysteps",
      "20261214210000-personflags",
      "20261215100000-branchpushes",
      "20261215190000-messagechangeids",
      "20261216020000-draftwrites",
      "20261219000000-limitpools",
      "20261221210000-messagefacts",
      "20261221220000-messagecontents",
      "20261222200000-owedremovals",
      "20261222210000-sessionreminders",
      "20261222220000-providerupdates",
      "20261222230000-keptreplies",
      "20261224040000-writtenfolders",
      "20261225040000-notputback",
      "20261225190000-organizationchatresponders",
      "20261226090000-chatinheritances",
      "20261226190000-owedcomparisons",
      "20261226200000-teammateissues",
      "20261226230000-packedpages",
      "20261226230000-spacemoves",
      "20261227050000-freedorganizationchats",
      "20261227080000-pushtexts",
      "20261227100000-issuedecisions",
      "20261228230000-heldreplies",
      "20261229040000-refusedwindows",
      "20261229150000-archivedchats",
      "20261229160000-accountorders",
      "20261229170000-workchecks",
      "20261229180000-automations",
      "20261230020000-works",
      "20261231200000-workresults",
      "20270101020000-messagelights"
    ].join(","), HostedMigrations.all.map(t => t.id).join(","));
    Assert.isTrue(HostedMigrations.all.every(t => t.statements.length > 0));
  }

  @TestMethod
  public async letsAChatHaveNoProjectInDesktopCoresDatabaseKeepingEveryRowThatPointsAtAChat(): Promise<void> {
    using folder = new TemporaryDirectory();
    const directory = new DataDirectory(folder.path);
    let before = "";
    {
      const beforeChatNames = HostedMigrations.all.slice(0, HostedMigrations.all.findIndex(t => t.id === "20261025210000-chatnames"));
      using database = await ModuleDatabase.openAsync(directory, "teamrun", beforeChatNames, new Date(), new RecordingOutput());
      database.run("INSERT INTO projects (id, rootPath, json, createdAt, updatedAt) VALUES ('pr1', '/work', '{}', 't', 't')");
      database.run("INSERT INTO teammates (id, name, json, createdAt, updatedAt) VALUES ('t1', 'alice', '{}', 't', 't')");
      for (const id of ["c1", "c2"]) {
        database.run("INSERT INTO conversations (id, projectId, json, createdAt, updatedAt) VALUES (?, 'pr1', '{}', 't', 't')", id);
        database.run("INSERT INTO messages (id, conversationId, sequence, status, json, createdAt, updatedAt) VALUES (?, ?, 1, 'Completed', '{}', 't', 't')", `${id}m`, id);
        database.run("INSERT INTO conversationTeammates (conversationId, teammateId, json, joinedAt) VALUES (?, 't1', '{}', 't')", id);
        database.run("INSERT INTO readingPositions (conversationId, json, updatedAt) VALUES (?, '{}', 't')", id);
      }
      database.run("INSERT INTO drafts (conversationId, json, revision, updatedAt) VALUES ('c1', '{}', 1, 't')");
      before = HostedMigrationsTests.countsOf(database, true);
    }

    using database = await ModuleDatabase.openAsync(directory, "teamrun", HostedMigrations.all, new Date(), new RecordingOutput());
    database.run("INSERT INTO chats (id, projectId, json, createdAt, updatedAt) VALUES ('c3', NULL, '{}', 't', 't')");

    Assert.areEqual("projects 1, chats 2, messages 2, teammates 1, chatTeammates 2, drafts 1, readingPositions 2", before);
    Assert.areEqual(before.replace("chats 2", "chats 3"), HostedMigrationsTests.countsOf(database, false));
    Assert.areEqual(1, database.read("PRAGMA foreign_keys")?.["foreign_keys"]);
    Assert.areEqual(0, database.readAll("PRAGMA foreign_key_check").length);
    Assert.throws(() => database.run("INSERT INTO chats (id, projectId, json, createdAt, updatedAt) VALUES ('c4', 'missing', '{}', 't', 't')"), Error);
    Assert.throws(() => database.run("DELETE FROM chats WHERE id = 'c1'"), Error);
  }

  @TestMethod
  public async leavesTheFeedItsHistoryAndABackupAsTheyWereWhenTheCoalescedChangesMigrationFailsAndAppliesItOnceRetried(): Promise<void> {
    using folder = new TemporaryDirectory();
    const directory = new DataDirectory(folder.path);
    const before = HostedMigrations.all.slice(0, HostedMigrations.all.findIndex(t => t.id === "20261213110000-coalescedchanges"));
    let feed = "";
    {
      using database = await ModuleDatabase.openAsync(directory, "teamrun", before, new Date("2026-12-12T00:00:00.000Z"), new RecordingOutput());
      for (const change of ["m1 Insert a", "m1 Update b", "m2 Update c", "m1 Update d", "m2 Update e"])
        database.run("INSERT INTO __changes (entity, entityId, operation, payload, createdAt) VALUES ('Message', ?, ?, ?, 't')", ...change.split(" "));
      database.run("CREATE TRIGGER changeUpdatesCoalesce AFTER DELETE ON __changes BEGIN SELECT 1; END");
      feed = HostedMigrationsTests.feedOf(database);
    }

    const failure = await Assert.throwsAsync(() => ModuleDatabase.openAsync(directory, "teamrun", HostedMigrations.all,
      new Date("2026-12-12T00:00:01.000Z"), new RecordingOutput()), MigrationException);
    let history = 0;
    {
      using database = await ModuleDatabase.openAsync(directory, "teamrun", before, new Date("2026-12-12T00:00:02.000Z"), new RecordingOutput());
      Assert.areEqual(feed, HostedMigrationsTests.feedOf(database));
      history = Number(database.read("SELECT COUNT(*) AS count FROM migration_history")?.["count"]);
      database.run("DROP TRIGGER changeUpdatesCoalesce");
    }
    const backups = readdirSync(directory.backupsFolder).filter(t => t.endsWith(".sqlite"));
    const backup = new DatabaseSync(join(directory.backupsFolder, backups[0] ?? "missing"), { readOnly: true });
    let backedUp = "";
    try {
      backedUp = backup.prepare(HostedMigrationsTests.selectFeed).all().map(t => String(t["change"])).join(",");
    }
    finally {
      backup.close();
    }
    using retried = await ModuleDatabase.openAsync(directory, "teamrun", HostedMigrations.all, new Date("2026-12-12T00:00:03.000Z"), new RecordingOutput());

    Assert.isTrue(failure.message.length > 0);
    Assert.areEqual("1:m1:Insert:a,2:m1:Update:b,3:m2:Update:c,4:m1:Update:d,5:m2:Update:e", feed);
    Assert.areEqual(before.length, history);
    Assert.areEqual(1, backups.length);
    Assert.areEqual(feed, backedUp);
    Assert.areEqual("1:m1:Insert:a,4:m1:Update:d,5:m2:Update:e", HostedMigrationsTests.feedOf(retried));
    Assert.areEqual("changeUpdatesCoalesce", String(retried.read("SELECT name FROM sqlite_master WHERE type = 'trigger' AND tbl_name = '__changes'")?.["name"]));
    Assert.areEqual(1, retried.read("PRAGMA secure_delete")?.["secure_delete"]);
    Assert.areEqual(Resources.vacuumWork, String(retried.read(Resources.selectOwedReclaims)?.[Resources.workColumn]));
    Assert.areEqual(HostedMigrations.all.length, retried.appliedMigrations.length);
  }

  @TestMethod
  public buildsTheChatEnginesTablesInAnEmptyDatabase(): void {
    using database = new MemoryModuleDatabase(HostedMigrations.all);

    const tables = database.readAll("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").map(t => String(t["name"]));

    Assert.isTrue(tables.includes("projects"));
    Assert.isTrue(tables.includes("teammates"));
    Assert.isTrue(tables.includes("drafts"));
    Assert.isTrue(tables.includes("chats"));
    Assert.isTrue(tables.includes("chatTeammates"));
    Assert.isTrue(tables.includes("sharedMcpServers"));
    Assert.isTrue(tables.includes("waitingMessages"));
  }

  private static feedOf(database: ModuleDatabase): string {
    return database.readAll(HostedMigrationsTests.selectFeed).map(t => String(t["change"])).join(",");
  }

  private static countsOf(database: ModuleDatabase, legacy: boolean): string {
    const counted = [new CountedTable("projects", "projects"), new CountedTable("conversations", "chats"), new CountedTable("messages", "messages"),
      new CountedTable("teammates", "teammates"), new CountedTable("conversationTeammates", "chatTeammates"), new CountedTable("drafts", "drafts"),
      new CountedTable("readingPositions", "readingPositions")];
    return counted
      .map(t => `${t.name} ${String(database.read(`SELECT COUNT(*) AS count FROM ${legacy ? t.earlier : t.name}`)?.["count"])}`).join(", ");
  }
}

class CountedTable {
  public readonly earlier: string;
  public readonly name: string;

  public constructor(earlier: string, name: string) {
    this.earlier = earlier;
    this.name = name;
  }
}
