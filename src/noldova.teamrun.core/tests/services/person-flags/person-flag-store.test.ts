/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { type DatabaseContext, Resources } from "@noldova/teamrun.core";
import { InstructionKey, PersonFlag } from "@noldova/teamrun.protocol";

import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";
import { TestDatabase } from "../../fixtures/test-database.fixture.js";

@TestClass
export class PersonFlagStoreTests {
  private static readonly BOBS: PersonFlag = PersonFlagStoreTests.flagOf("f1", "c1", "bob", "m1");
  private static readonly ELSEWHERE: PersonFlag = PersonFlagStoreTests.flagOf("f2", "c2", "bob", "m2");
  private static readonly DEFAULTS: PersonFlag = PersonFlagStoreTests.flagOf("f3", "c1", null, "m3");
  private static readonly OTHER_DEFAULTS: PersonFlag = PersonFlagStoreTests.flagOf("f4", "c2", null, "m4");

  @TestMethod
  public async listsAllFlagsAsKeptATeammatesOverAllChatsAndTheDefaultTeammatesByChat(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    await using context = await PersonFlagStoreTests.openAsync(directory);

    Assert.areEqual(JSON.stringify([PersonFlagStoreTests.BOBS, PersonFlagStoreTests.ELSEWHERE, PersonFlagStoreTests.DEFAULTS, PersonFlagStoreTests.OTHER_DEFAULTS]
      .map(t => t.toJson())), JSON.stringify((await context.personFlags.listAsync()).map(t => t.toJson())));
    Assert.areEqual("f1,f2", PersonFlagStoreTests.idsOf(await context.personFlags.listOfAsync("c1", "bob")));
    Assert.areEqual("f3", PersonFlagStoreTests.idsOf(await context.personFlags.listOfAsync("c1", null)));
    Assert.areEqual(String.empty, PersonFlagStoreTests.idsOf(await context.personFlags.listOfAsync("c1", "alice")));
  }

  @TestMethod
  public async removesOneFlagAndThoseOfATeammateAMessageOrAChatAlone(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    await using context = await PersonFlagStoreTests.openAsync(directory);
    const left: string[] = [];

    for (const index of [0, 1, 2, 3]) {
      await context.database.connection.runInTransactionAsync(async transaction => {
        if (index === 0)
          await context.personFlags.removeAsync("f1", transaction);
        else if (index === 1)
          await context.personFlags.removeTeammateAsync("bob", transaction);
        else if (index === 2)
          await context.personFlags.removeMessageAsync("m3", transaction);
        else
          await context.personFlags.removeChatAsync("c2", transaction);
      });
      left.push(PersonFlagStoreTests.idsOf(await context.personFlags.listAsync()));
    }

    Assert.areEqual("f2,f3,f4 | f3,f4 | f4 | ", left.join(" | "));
  }

  @TestMethod
  public async removesTheAnsweredFlagsOfTheMessagesChatAndItsRecipientsAloneAndGivesTheOnesLeft(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    await using context = await PersonFlagStoreTests.openAsync(directory);

    const left = await context.database.connection.runInTransactionAsync(async transaction => [
      await context.personFlags.removeAnsweredAsync("c1", [], ["bob"], transaction),
      await context.personFlags.removeAnsweredAsync("c1", ["f2", "gone"], ["bob", null], transaction),
      await context.personFlags.removeAnsweredAsync("c1", ["f1", "f3"], ["alice"], transaction),
      await context.personFlags.removeAnsweredAsync("c1", ["f1", "f2", "f3"], ["bob"], transaction)
    ]);

    Assert.areEqual("none,none,none,c1:f3", left.map(t => Object.isNull(t) ? "none" : `${t.chatId}:${PersonFlagStoreTests.idsOf(t.flags)}`).join(","));
    Assert.areEqual("f2,f3,f4", PersonFlagStoreTests.idsOf(await context.personFlags.listAsync()));
    Assert.areEqual("f3", PersonFlagStoreTests.idsOf((await context.personFlags.ofChatAsync("c1")).flags));
  }

  @TestMethod
  public async writesTheOpenFlagsOfTheChatAloneIntoThePromptInThePersonsWordsAndNothingWithoutAny(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    await using context = await PersonFlagStoreTests.openAsync(directory);
    const edits = new Map([[InstructionKey.OpenFlags, "Still open:\n{flags}"]]);

    Assert.areEqual(`\n\n${Resources.formatOpenPersonFlags([PersonFlagStoreTests.BOBS])}`, await context.personFlags.promptOfAsync("c1", "bob", new Map()));
    Assert.areEqual(`\n\n${Resources.formatOpenPersonFlags([PersonFlagStoreTests.BOBS], edits)}`, await context.personFlags.promptOfAsync("c1", "bob", edits));
    Assert.areEqual(String.empty, await context.personFlags.promptOfAsync("c1", "alice", new Map()));
    Assert.areEqual(String.empty, await context.personFlags.promptOfAsync("c1", "bob", edits, ["f1"]));
  }

  private static async openAsync(directory: TemporaryDataDirectory): Promise<DatabaseContext> {
    const context = await TestDatabase.openAsync(directory.path);
    await context.database.connection.runInTransactionAsync(async transaction => {
      for (const chatId of ["c1", "c2"])
        await transaction.executeAsync(new SqlQuery(Resources.insertChat, [chatId, null, "{}", "t", "t"]));
      for (const flag of [PersonFlagStoreTests.BOBS, PersonFlagStoreTests.ELSEWHERE, PersonFlagStoreTests.DEFAULTS, PersonFlagStoreTests.OTHER_DEFAULTS])
        await context.personFlags.addAsync(flag, transaction);
    });
    return context;
  }

  private static flagOf(id: string, chatId: string, teammateId: string | null, messageId: string): PersonFlag {
    return new PersonFlag(id, chatId, teammateId, messageId, 1, `Line of ${id}`, "2026-12-14T08:00:00.000Z");
  }

  private static idsOf(flags: readonly PersonFlag[]): string {
    return flags.map(t => t.id).join(",");
  }
}
