/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { writeFileSync } from "node:fs";

import { ToolCall } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { DatabaseContext, HeldDatabases, OwedRemovalKind } from "@noldova/teamrun.core";
import { TeamRunPagesHost } from "@noldova/teamrun.runtime";

import { ChangeServices } from "../fixtures/change-services.fixture.js";
import { TemporaryDirectory } from "../fixtures/temporary-directory.fixture.js";

@TestClass
export class TeamRunPagesHostTests {
  @TestMethod
  public async readsTheChatTheFolderAndTheTeammateFromATeammatesCall(): Promise<void> {
    using directory = new TemporaryDirectory();
    await using context = await DatabaseContext.openAsync(directory.path);
    const host = TeamRunPagesHostTests.hostOf(context);
    const call = TeamRunPagesHostTests.callOf("c1/t1", { "terminal.folder": "/work", agentName: "Opus" });

    Assert.areEqual("c1", host.chatOf(call));
    Assert.areEqual("/work", host.folderOf(call));
    Assert.areEqual(JSON.stringify({ teammateId: "t1", name: "Opus" }), JSON.stringify(host.authorOf(call).toJson()));
  }

  @TestMethod
  public async namesTheChatsOwnTeammateByNoIdAndRefusesACallWithNoFolder(): Promise<void> {
    using directory = new TemporaryDirectory();
    await using context = await DatabaseContext.openAsync(directory.path);
    const host = TeamRunPagesHostTests.hostOf(context);
    const call = TeamRunPagesHostTests.callOf("c1/default", { agentName: "Claude" });

    Assert.areEqual(JSON.stringify({ teammateId: null, name: "Claude" }), JSON.stringify(host.authorOf(call).toJson()));
    Assert.throws(() => host.folderOf(call), JsonException);
  }

  @TestMethod
  public async readsTheChatsExtraFoldersAndNoneForAChatTeamRunNoLongerHas(): Promise<void> {
    using directory = new TemporaryDirectory();
    await using context = await DatabaseContext.openAsync(directory.path);
    const host = TeamRunPagesHostTests.hostOf(context);

    Assert.areEqual("/work/docs", (await host.extraFoldersOfAsync(TeamRunPagesHostTests.callOf("c2/t1", {}))).join());
    Assert.areEqual(0, (await host.extraFoldersOfAsync(TeamRunPagesHostTests.callOf("c1/t1", {}))).length);
    Assert.areEqual(0, (await host.extraFoldersOfAsync(TeamRunPagesHostTests.callOf("gone/t1", {}))).length);
  }

  @TestMethod
  public async tellsWhetherAChatIsStillThere(): Promise<void> {
    using directory = new TemporaryDirectory();
    await using context = await DatabaseContext.openAsync(directory.path);
    const host = TeamRunPagesHostTests.hostOf(context);

    Assert.areEqual("true,false", [await host.hasChatAsync("c1"), await host.hasChatAsync("gone")].join());
  }

  @TestMethod
  public async namesTheDeletedChatsWhosePagesAreOwedUntilTheyAreGone(): Promise<void> {
    using directory = new TemporaryDirectory();
    await using context = await DatabaseContext.openAsync(directory.path);
    const host = TeamRunPagesHostTests.hostOf(context);
    await context.database.connection.runInTransactionAsync(t => context.owedRemovals.addAsync(OwedRemovalKind.Pages, ["c1", "c2"], t));

    const owed = await host.deletedChatsAsync();
    await host.pagesRemovedAsync("c1");

    Assert.areEqual("c1,c2|c2", [owed.join(), (await host.deletedChatsAsync()).join()].join("|"));
  }

  @TestMethod
  public async tellsWhetherAFileIsADatabaseTheAppHoldsOpen(): Promise<void> {
    using directory = new TemporaryDirectory();
    await using context = await DatabaseContext.openAsync(directory.path);
    const host = TeamRunPagesHostTests.hostOf(context);
    const files = ["held.sqlite", "free.html"].map(t => directory.resolve(t));
    files.forEach(t => writeFileSync(t, "words"));
    using _ = new HeldDatabases(() => files.slice(0, 1));

    Assert.areEqual("true,false", files.map(t => host.isHeld(t)).join());
  }

  private static hostOf(context: DatabaseContext): TeamRunPagesHost {
    return new TeamRunPagesHost(new ChangeServices().chatsService, context.owedRemovals);
  }

  private static callOf(scope: string, bindings: Record<string, string>): ToolCall {
    return new ToolCall("s1", scope, bindings, {}, 30_000, new AbortController().signal);
  }
}
