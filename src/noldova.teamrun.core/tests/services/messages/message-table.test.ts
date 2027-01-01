/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { DatabaseContext, MessageQuery, MessageReach, MessagesService, Resources, UnflushedTransaction } from "@noldova/teamrun.core";
import {
  ChatIdParams, DetailKind, ErrorCode, type Message, MessageDetail, MessageListParams, MessageStatus, SubAgent, SubAgentStatus
} from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { OpenReply } from "../../fixtures/open-reply.fixture.js";
import { ReplyReads } from "../../fixtures/reply-reads.fixture.js";
import { StatementTrap } from "../../fixtures/statement-trap.fixture.js";
import { TestDatabase } from "../../fixtures/test-database.fixture.js";

@TestClass
export class MessageTableTests {
  private static readonly refuseSteps: string =
    "CREATE TEMP TRIGGER refused BEFORE INSERT ON main.openReplySteps BEGIN SELECT RAISE(ABORT, 'the disk is full'); END";
  private static readonly refuseJoins: string =
    "CREATE TEMP TRIGGER refused BEFORE DELETE ON main.openReplySteps BEGIN SELECT RAISE(ABORT, 'the disk is full'); END";
  private static readonly refuseMessages: string =
    "CREATE TEMP TRIGGER refused BEFORE UPDATE ON main.messages BEGIN SELECT RAISE(ABORT, 'the disk is full'); END";
  private static readonly allow: string = "DROP TRIGGER refused";

  @TestMethod
  public async writesOnlyTheStepOrTheUsageThatChangedWhileAReplyRuns(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await OpenReply.createAsync(host);
    const whole = await OpenReply.readStoredAsync(host.context);

    const added = OpenReply.withStep(reply, "one");
    await host.messages.updateAsync(added);
    const changed = OpenReply.withText(added, "A second needle");
    await host.messages.updateAsync(changed);
    const used = OpenReply.withUsage(changed, 5);
    await host.messages.updateAsync(used);
    await host.messages.updateAsync(used);

    Assert.areEqual(whole, await OpenReply.readStoredAsync(host.context));
    Assert.areEqual("-1,4,5", await OpenReply.readRowsAsync(host.context));
    Assert.areEqual(JSON.stringify(used.toJson()), await MessageTableTests.findAsync(host.messages));
    Assert.areEqual(JSON.stringify(used.toJson()), await OpenReply.readStoredAsync(host.context));
    Assert.areEqual("", await OpenReply.readRowsAsync(host.context));
  }

  @TestMethod
  public async onlyAStreamedSaveOfARunningReplyOrSubAgentSettlesBeforeItIsOnTheDisk(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await OpenReply.createAsync(host);
    const first = OpenReply.withStep(reply, "one");
    const second = OpenReply.withStep(first, "two");
    const marks: boolean[] = [];
    let settled = second;
    {
      using _ = new StatementTrap(host.context.database.connection, (t, transaction) => {
        if ([Resources.upsertOpenReplyStep, Resources.updateMessage].includes(t.text))
          marks.push(!Object.isNull(transaction) && UnflushedTransaction.isMarked(transaction));
        return t;
      });
      await host.messages.updateStreamedAsync(first);
      await host.messages.updateAsync(second);
      const ended = second.withStatus(MessageStatus.Completed, "t");
      await host.messages.updateStreamedAsync(ended);
      const third = OpenReply.withStep(ended, "three");
      await host.messages.updateStreamedAsync(third);
      settled = OpenReply.withSubAgentDone(third);
      await host.messages.updateStreamedAsync(settled);
    }

    Assert.areEqual("true,false,false,true,false", marks.join());
    Assert.areEqual(JSON.stringify(settled.toJson()), await OpenReply.readStoredAsync(host.context));
  }

  @TestMethod
  public async noReadOfARunningReplyWaitsForTheDisk(): Promise<void> {
    await using host = await CoreHost.createAsync();
    let reply = await OpenReply.createAsync(host);
    const reads = new ReplyReads(host, reply);

    for (const [index, name] of ReplyReads.NAMES.entries()) {
      reply = OpenReply.withText(reply, `Needle ${index}`);
      await MessageTableTests.storeWholeAsync(host, reply);
      reply = OpenReply.withUsage(reply, index + 1);
      await host.messages.updateAsync(reply);
      const marks: boolean[] = [];
      {
        using _ = new StatementTrap(host.context.database.connection, (t, transaction) => {
          if (t.text === Resources.joinOpenReplySteps)
            marks.push(!Object.isNull(transaction) && UnflushedTransaction.isMarked(transaction));
          return t;
        });
        await reads.readAsync(name);
      }

      Assert.areEqual(ReplyReads.SAVED_FACTS.includes(name) ? "" : "true", marks.join(), name);
    }
  }

  @TestMethod
  public async goesOnWithSingleStepsAfterAReadWroteTheReplyWhole(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const first = OpenReply.withStep(await OpenReply.createAsync(host), "one");
    await host.messages.updateAsync(first);
    await host.messages.findAsync(first.id);

    const second = OpenReply.withStep(first, "two");
    await host.messages.updateAsync(second);

    Assert.areEqual("6", await OpenReply.readRowsAsync(host.context));
    Assert.areEqual(JSON.stringify(second.toJson()), await MessageTableTests.findAsync(host.messages));
  }

  @TestMethod
  public async writesTheReplyWholeWhenMoreThanOneThingChangedAStepWasTakenOutOrItsStatusChanged(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await OpenReply.createAsync(host);
    const step = OpenReply.withStep(reply, "one");
    const two = OpenReply.withText(OpenReply.withStep(step, "two"), "Both");
    const waiting = two.withStatus(MessageStatus.AwaitingApproval, null);
    const changes: readonly Message[] = [two, OpenReply.withUsage(OpenReply.withText(step, "And its usage"), 7), OpenReply.withStep(OpenReply.withStep(step, "a"), "b"),
      step.withDetails(step.details.slice(1)), waiting, waiting.withStatus(MessageStatus.Completed, "t2")];

    for (const change of changes) {
      await MessageTableTests.storeWholeAsync(host, reply);
      await host.messages.updateAsync(step);
      Assert.areEqual("5", await OpenReply.readRowsAsync(host.context));
      await host.messages.updateAsync(change);

      Assert.areEqual("", await OpenReply.readRowsAsync(host.context));
      Assert.areEqual(JSON.stringify(change.toJson()), await OpenReply.readStoredAsync(host.context));
    }
  }

  @TestMethod
  public async showsEveryReadARunningReplyWithItsNewestStepAndUsage(): Promise<void> {
    await using host = await CoreHost.createAsync();
    let reply = await OpenReply.createAsync(host);
    const reads = new ReplyReads(host, reply);

    for (const [index, name] of ReplyReads.NAMES.entries()) {
      await MessageTableTests.storeWholeAsync(host, reply);
      reply = OpenReply.withText(reply, `Needle ${index}`);
      await host.messages.updateAsync(reply);
      reply = OpenReply.withUsage(reply, index + 1);
      await host.messages.updateAsync(reply);
      Assert.areEqual("-1,4", await OpenReply.readRowsAsync(host.context), name);

      const running = await reads.readAsync(name);

      Assert.areEqual(ReplyReads.SAVED_FACTS.includes(name) ? "-1,4" : "", await OpenReply.readRowsAsync(host.context), name);
      await MessageTableTests.storeWholeAsync(host, reply);
      Assert.areEqual(await reads.readAsync(name), running, name);
    }
  }

  @TestMethod
  public async keepsEveryStepWhenTeamRunStopsJustBeforeWhileOrJustAfterAReadJoinsTheReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const step = OpenReply.withStep(await OpenReply.createAsync(host), "one");
    await host.messages.updateAsync(step);
    const reply = OpenReply.withUsage(step, 3);
    await host.messages.updateAsync(reply);
    const stored = JSON.stringify(reply.toJson());

    const before = MessageTableTests.copyStopped(host, "before");
    const during = await host.context.database.connection.runInTransactionAsync(async transaction => {
      await host.messages.findAsync(reply.id, transaction);
      Assert.areEqual("", await OpenReply.readRowsAsync(transaction));
      return MessageTableTests.copyStopped(host, "during");
    });
    const after = MessageTableTests.copyStopped(host, "after");

    Assert.areEqual(`-1,5|${stored}|${stored}|`, await MessageTableTests.startAsync(before));
    Assert.areEqual(`-1,5|${stored}|${stored}|`, await MessageTableTests.startAsync(during));
    Assert.areEqual(`|${stored}|${stored}|`, await MessageTableTests.startAsync(after));
  }

  @TestMethod
  public async joinsTheRepliesAtTheNextStartAgainWhenTheStartStoppedWhileItJoinedThem(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = OpenReply.withStep(await OpenReply.createAsync(host), "one");
    await host.messages.updateAsync(reply);
    const first = MessageTableTests.copyStopped(host, "first");
    const second = join(host.directory.path, "second");
    {
      await using starting = await TestDatabase.openAsync(first);
      await starting.database.connection.runInTransactionAsync(async transaction => {
        await new MessagesService(starting).listOpenAsync(transaction);
        MessageTableTests.copyFiles(first, second);
      });
    }

    const stored = JSON.stringify(reply.toJson());
    Assert.areEqual(`5|${stored}|${stored}|`, await MessageTableTests.startAsync(second));
    Assert.areEqual(`|${stored}|${stored}|`, await MessageTableTests.startAsync(second));
  }

  @TestMethod
  public async givesTheSameMessageWhenTheSameStepsAreJoinedTwice(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = OpenReply.withStep(await OpenReply.createAsync(host), "one");
    await host.messages.updateAsync(reply);
    const connection = host.context.database.connection;

    await connection.executeAsync(new SqlQuery(Resources.joinOpenReplySteps, [reply.id]));
    const once = await OpenReply.readStoredAsync(host.context);
    await connection.executeAsync(new SqlQuery(Resources.joinOpenReplySteps, [reply.id]));

    Assert.areEqual(JSON.stringify(reply.toJson()), once);
    Assert.areEqual(once, await OpenReply.readStoredAsync(host.context));
  }

  @TestMethod
  public async keepsTheRowsAndWritesTheReplyWholeNextWhenSavingAStepFailed(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const first = OpenReply.withStep(await OpenReply.createAsync(host), "one");
    await host.messages.updateAsync(first);
    const connection = host.context.database.connection;
    await connection.executeAsync(new SqlQuery(MessageTableTests.refuseSteps));
    const second = OpenReply.withStep(first, "two");

    await Assert.throwsAsync(() => host.messages.updateAsync(second), Error);
    Assert.areEqual("5", await OpenReply.readRowsAsync(host.context));
    const third = OpenReply.withStep(second, "three");
    await host.messages.updateAsync(third);

    Assert.areEqual("", await OpenReply.readRowsAsync(host.context));
    Assert.areEqual(JSON.stringify(third.toJson()), await OpenReply.readStoredAsync(host.context));
    await connection.executeAsync(new SqlQuery(MessageTableTests.allow));
    await host.messages.updateAsync(OpenReply.withStep(third, "four"));
    Assert.areEqual("8", await OpenReply.readRowsAsync(host.context));
  }

  @TestMethod
  public async keepsTheRowsAndTheStoredReplyWhenJoiningThemOrWritingTheReplyWholeFailed(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await OpenReply.createAsync(host);
    const whole = await OpenReply.readStoredAsync(host.context);
    const step = OpenReply.withStep(reply, "one");
    await host.messages.updateAsync(step);
    const ended = step.withStatus(MessageStatus.Completed, "t2");
    const connection = host.context.database.connection;

    for (const refusal of [MessageTableTests.refuseJoins, MessageTableTests.refuseMessages]) {
      await connection.executeAsync(new SqlQuery(refusal));
      await Assert.throwsAsync(() => host.messages.findAsync(reply.id), Error);
      await Assert.throwsAsync(() => host.messages.updateAsync(ended), Error);
      await connection.executeAsync(new SqlQuery(MessageTableTests.allow));
      Assert.areEqual("5", await OpenReply.readRowsAsync(host.context));
      Assert.areEqual(whole, await OpenReply.readStoredAsync(host.context));
    }

    Assert.areEqual(JSON.stringify(step.toJson()), await MessageTableTests.findAsync(host.messages));
    await host.messages.updateAsync(ended);
    Assert.areEqual(JSON.stringify(ended.toJson()), await MessageTableTests.findAsync(host.messages));
  }

  @TestMethod
  public async keepsBothOfTwoSavesThatDidNotWaitForEachOther(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const first = OpenReply.withStep(await OpenReply.createAsync(host), "one");
    const second = OpenReply.withStep(first, "two");

    await Promise.all([host.messages.updateAsync(first), host.messages.updateAsync(second)]);

    Assert.areEqual(JSON.stringify(second.toJson()), await MessageTableTests.findAsync(host.messages));
  }

  @TestMethod
  public async showsAStepSavedWhileAReadRanInTheNextRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const first = OpenReply.withStep(await OpenReply.createAsync(host), "one");
    await host.messages.listOpenAsync();
    await host.messages.updateAsync(first);
    const second = OpenReply.withStep(first, "two");

    const [read] = await Promise.all([host.messages.findAsync(first.id), host.messages.updateAsync(second)]);

    Assert.areEqual(JSON.stringify(first.toJson()), JSON.stringify(read?.toJson()));
    Assert.areEqual("6", await OpenReply.readRowsAsync(host.context));
    Assert.areEqual(JSON.stringify(second.toJson()), await MessageTableTests.findAsync(host.messages));
    Assert.areEqual("", await OpenReply.readRowsAsync(host.context));
  }

  @TestMethod
  public async joinsEveryReplyAnEarlierStartLeftBeforeTheFirstReadOfAnyMessage(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = OpenReply.withStep(await OpenReply.createAsync(host), "one");
    await host.messages.updateAsync(reply);
    const folder = MessageTableTests.copyStopped(host, "stopped");

    await using context = await TestDatabase.openAsync(folder);
    const messages = new MessagesService(context);
    await Promise.all([messages.findAsync("another"), messages.findAsync(reply.id)]);

    Assert.areEqual("", await OpenReply.readRowsAsync(context));
    Assert.areEqual(JSON.stringify(reply.toJson()), await MessageTableTests.findAsync(messages));
  }

  @TestMethod
  public async leavesNoRowsWhenTheRunningRepliesChatOrTheReplyItselfIsDeleted(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await OpenReply.createAsync(host);
    const step = OpenReply.withStep(reply, "one");
    const table = host.context.messageTable;
    await host.messages.updateAsync(step);
    await host.context.database.connection.runInTransactionAsync(t => table.deleteFromSequenceAsync(reply.chatId, 2, t));
    Assert.areEqual("5", await OpenReply.readRowsAsync(host.context));

    await host.context.database.connection.runInTransactionAsync(t => table.deleteFromSequenceAsync(reply.chatId, 1, t));

    Assert.areEqual("", await OpenReply.readRowsAsync(host.context));
    Assert.isNull(await host.messages.findAsync(reply.id));
    await host.messages.insertAsync(reply);
    await host.messages.updateAsync(reply);
    await host.messages.updateAsync(step);
    Assert.areEqual("5", await OpenReply.readRowsAsync(host.context));

    await Assert.throwsAsync(() => host.chats.deleteAsync(new ChatIdParams(reply.chatId)), ServiceException);
    Assert.areEqual("5", await OpenReply.readRowsAsync(host.context));
    await host.context.database.connection.runInTransactionAsync(t => table.deleteByChatAsync(reply.chatId, t));

    Assert.areEqual("", await OpenReply.readRowsAsync(host.context));
    Assert.isNull(await host.messages.findAsync(reply.id));
  }

  @TestMethod
  public async writesNothingForAReplyThatIsGoneByItsNextStep(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await OpenReply.createAsync(host);
    await host.context.database.connection.runInTransactionAsync(t => host.context.messageTable.deleteByChatAsync(reply.chatId, t));
    const step = OpenReply.withStep(reply, "one");

    await host.messages.updateAsync(step);
    await host.messages.updateAsync(OpenReply.withStep(step, "two"));

    Assert.areEqual("", await OpenReply.readRowsAsync(host.context));
    Assert.isNull(await host.messages.findAsync(reply.id));
  }

  @TestMethod
  public async putsTheRowsIntoACopyOfTheDatabaseSoTheCopyShowsTheWholeReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = OpenReply.withStep(await OpenReply.createAsync(host), "one");
    await host.messages.updateAsync(reply);
    const copy = join(host.directory.path, "copy");
    mkdirSync(copy);

    await host.context.database.connection.executeAsync(new SqlQuery("VACUUM INTO ?", [join(copy, TestDatabase.FILE_NAME)]));

    const stored = JSON.stringify(reply.toJson());
    Assert.areEqual(`5|${stored}|${stored}|`, await MessageTableTests.startAsync(copy));
  }

  @TestMethod
  public async keepsTheRowsWhenAVersionThatDoesNotKnowTheNewestMigrationRefusesTheDatabase(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = OpenReply.withStep(await OpenReply.createAsync(host), "one");
    await host.messages.updateAsync(reply);
    const connection = host.context.database.connection;
    await connection.executeAsync(new SqlQuery("INSERT INTO __migrations (id, appliedAt) VALUES ('9999-future', 't')"));

    const refused = await Assert.throwsAsync(() => DatabaseContext.openAsync(host.directory.path), ServiceException);

    Assert.areEqual(ErrorCode.VersionMismatch, refused.info.name);
    Assert.areEqual("5", await OpenReply.readRowsAsync(host.context));
    Assert.areEqual(JSON.stringify(reply.toJson()), await MessageTableTests.findAsync(host.messages));
  }

  @TestMethod
  public async joinsOnlyTheRepliesAStatementReachesAndRunsAStatementThatReachesNoneOnItsOwn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = OpenReply.withStep(await OpenReply.createAsync(host), "one");
    await host.messages.listOpenAsync();
    await host.messages.updateAsync(reply);
    const table = host.context.messageTable;

    await table.queryAsync(new MessageQuery(Resources.selectMessageById, [reply.id], MessageReach.none));
    await table.queryAsync(new MessageQuery(Resources.selectMessageById, [reply.id], MessageReach.ofMessage("another")));
    await table.queryAsync(new MessageQuery(Resources.selectMessageById, [reply.id], MessageReach.ofChat("another")));
    Assert.areEqual(1, await table.executeAsync(new MessageQuery(Resources.updateMessageCheckpoint, ["c1", reply.id], MessageReach.none)));
    Assert.areEqual("5", await OpenReply.readRowsAsync(host.context));

    Assert.areEqual(1, await table.executeAsync(new MessageQuery(Resources.updateMessageCheckpoint, ["c2", reply.id], MessageReach.ofMessage(reply.id))));

    Assert.areEqual("", await OpenReply.readRowsAsync(host.context));
    Assert.areEqual("c2", await host.messages.findCheckpointAsync(reply.id));
    Assert.areEqual(JSON.stringify(reply.toJson()), await OpenReply.readStoredAsync(host.context));
  }

  @TestMethod
  public async readsAReplyWithOnlyTheStatementAskedOnceItWasWrittenWhole(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await OpenReply.createAsync(host);
    await host.messages.listOpenAsync();
    const stepped = OpenReply.withStep(reply, "one");
    await host.messages.updateAsync(stepped);
    const ended = stepped.withStatus(MessageStatus.Completed, "t2");
    await host.messages.updateFoundAsync(ended);
    await host.context.messageShortening.whenEndedAsync();
    const read = await MessageTableTests.listStatementsAsync(host);
    await host.messages.updateAsync(OpenReply.withStep(reply, "again"));
    await host.messages.updateAsync(ended);
    await host.context.messageShortening.whenEndedAsync();
    const readAgain = await MessageTableTests.listStatementsAsync(host);

    Assert.areEqual(Resources.selectMessageById, read.join("|"));
    Assert.areEqual(Resources.selectMessageById, readAgain.join("|"));
    Assert.areEqual(JSON.stringify(ended.toJson()), await MessageTableTests.findAsync(host.messages));
  }

  @TestMethod
  public async readsADeletedChatsReplyWithOnlyTheStatementAsked(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await OpenReply.createAsync(host);
    await host.messages.listOpenAsync();
    await host.messages.updateAsync(OpenReply.withStep(reply, "one"));
    await host.context.messageTable.runInTransactionAsync(t => host.context.messageTable.deleteByChatAsync(reply.chatId, t));

    const read = await MessageTableTests.listStatementsAsync(host);

    Assert.areEqual(Resources.selectMessageById, read.join("|"));
    Assert.isNull(await host.messages.findAsync(reply.id));
  }

  @TestMethod
  public async joinsAReplyWhoseWholeWriteWasRolledBackOrThatWasSavedAgainBehindIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await OpenReply.createAsync(host);
    await host.messages.listOpenAsync();
    const step = OpenReply.withStep(reply, "one");
    await host.messages.updateAsync(step);
    const table = host.context.messageTable;
    const failure = new Error("stopped");

    const thrown = await Assert.throwsAsync(() => table.runInTransactionAsync(async t => {
      await host.messages.updateAsync(reply, t);
      throw failure;
    }), Error);
    const rolledBack = await MessageTableTests.findAsync(host.messages);
    await host.messages.updateAsync(step);
    const next = OpenReply.withStep(step, "two");
    const joined = table.queryAsync(new MessageQuery(Resources.selectMessageById, [reply.id], MessageReach.ofMessage(reply.id)));
    const saved = host.messages.updateAsync(next);
    await Promise.all([joined, saved]);

    Assert.areEqual(failure, thrown);
    Assert.areEqual(JSON.stringify(step.toJson()), rolledBack);
    Assert.areEqual(JSON.stringify(next.toJson()), await MessageTableTests.findAsync(host.messages));
  }

  @TestMethod
  public async writesOnlyAPlainStepOfAnEndedReplyWhileItsSubAgentRunsAndTheReplyWholeOnceItEnds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const ended = (await OpenReply.createAsync(host)).withStatus(MessageStatus.Completed, "t2");
    await host.messages.updateAsync(ended);
    const whole = await OpenReply.readStoredAsync(host.context);

    const one = OpenReply.withStep(ended, "one");
    await host.messages.updateStreamedAsync(one);
    const two = OpenReply.withStep(one, "two");
    await host.messages.updateAsync(two);

    Assert.areEqual("5,6", await OpenReply.readRowsAsync(host.context));
    Assert.areEqual(whole, await OpenReply.readStoredAsync(host.context));
    const stopped = MessageTableTests.copyStopped(host, "stopped");
    Assert.areEqual(JSON.stringify(two.toJson()), await MessageTableTests.findAsync(host.messages));
    Assert.areEqual("", await OpenReply.readRowsAsync(host.context));
    {
      await using context = await TestDatabase.openAsync(stopped);
      const messages = new MessagesService(context);
      const listed = await messages.listAsync(new MessageListParams(ended.chatId, null));
      Assert.areEqual(JSON.stringify([two.toJson()]), JSON.stringify(listed.map(t => t.toJson())));
      Assert.areEqual("", await OpenReply.readRowsAsync(context));
    }
    const three = OpenReply.withStep(two, "three");
    await host.messages.updateAsync(three);
    Assert.areEqual("7", await OpenReply.readRowsAsync(host.context));
    const text = OpenReply.withText(three, "Another needle");
    await host.messages.updateAsync(text);
    Assert.areEqual("", await OpenReply.readRowsAsync(host.context));
    const done = OpenReply.withSubAgentDone(OpenReply.withStep(text, "four"));
    await host.messages.updateAsync(done);
    Assert.areEqual(JSON.stringify(done.toJson()), await OpenReply.readStoredAsync(host.context));
    const five = OpenReply.withStep(done, "five");
    await host.messages.updateAsync(five);

    Assert.areEqual("", await OpenReply.readRowsAsync(host.context));
    Assert.areEqual(JSON.stringify(five.toJson()), await OpenReply.readStoredAsync(host.context));
    Assert.isFalse(await host.messages.isSavedAsync(five));
  }

  @TestMethod
  @TestData("nothing", true)
  @TestData("sizes", false)
  @TestData("whole", false)
  @TestData("sessions", false)
  @TestData("value", false)
  @TestData("another chat", true)
  @TestData("deleted", false)
  @TestData("row", false)
  public async knowsAMessageItSavedUntilSomethingElseChangesOrDeletesIt(change: string, isSaved: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = (await OpenReply.createAsync(host)).withStatus(MessageStatus.Completed, "t2");
    Assert.isFalse(await host.messages.isSavedAsync(reply));
    await host.messages.updateAsync(reply);
    Assert.isTrue(await host.messages.isSavedAsync(reply));

    await MessageTableTests.changeAsync(host, reply, change);

    Assert.areEqual(isSaved, await host.messages.isSavedAsync(reply));
    Assert.isFalse(await host.messages.isSavedAsync(OpenReply.withStep(reply, "other")));
  }

  @TestMethod
  public async addsANoteToAnEndedReplyWithoutReadingOrWritingItWhole(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const ended = OpenReply.withSubAgentDone(await OpenReply.createAsync(host)).withStatus(MessageStatus.Completed, "t2");
    await host.messages.updateAsync(ended);
    await host.context.messageShortening.whenEndedAsync();
    const whole = await OpenReply.readStoredAsync(host.context);
    const counts: string[] = [];
    let one: Message | null;
    let two: Message | null = null;
    {
      using trap = new StatementTrap(host.context.database.connection);
      one = await host.messages.appendEndedAsync(ended, MessageTableTests.noteAt(ended.details.length, "one"));
      if (!Object.isNull(one))
        two = await host.messages.appendEndedAsync(one, MessageTableTests.noteAt(one.details.length, "two"));
      for (const text of [Resources.selectMessageById, Resources.updateMessage, Resources.joinOpenReplySteps, Resources.upsertOpenReplyStep])
        counts.push(String(trap.count(text)));
    }
    const rows = await OpenReply.readRowsAsync(host.context);

    Assert.areEqual("0,0,0,2", counts.join());
    Assert.areEqual([ended.details.length, ended.details.length + 1].join(), rows);
    Assert.areEqual(whole, await OpenReply.readStoredAsync(host.context));
    Assert.areEqual("one,two", two?.details.slice(-2).map(t => t.text).join());
    Assert.areEqual(JSON.stringify(two?.toJson()), await MessageTableTests.findAsync(host.messages));
    Assert.areEqual("", await OpenReply.readRowsAsync(host.context));
  }

  @TestMethod
  public async addsToTheStoredReplyWhenItHasOtherStepsOrTheStepBelongsInItsSearch(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const ended = OpenReply.withSubAgentDone(await OpenReply.createAsync(host)).withStatus(MessageStatus.Completed, "t2");
    await host.messages.updateAsync(ended);
    const count = ended.details.length;

    const one = await host.messages.appendEndedAsync(ended, MessageTableTests.noteAt(count, "one"));
    const late = await host.messages.appendEndedAsync(ended, MessageTableTests.noteAt(count, "late"));
    const text = Object.isNull(late) ? null
      : await host.messages.appendEndedAsync(late, new MessageDetail(late.details.length, DetailKind.Text, "Another needle", null, "t3"));
    const helper = new SubAgent("t9", null, "Explore", null, SubAgentStatus.Completed, true);
    const added = Object.isNull(text) ? null
      : await host.messages.appendEndedAsync(text, new MessageDetail(text.details.length, DetailKind.SubAgent, "Explore", helper.toJson(), "t3"));
    const rows = await OpenReply.readRowsAsync(host.context);
    const stored = await OpenReply.readStoredAsync(host.context);
    await host.context.database.connection.executeAsync(new SqlQuery("DELETE FROM messages WHERE id = ?", [ended.id]));
    const gone = await host.messages.appendEndedAsync(ended, MessageTableTests.noteAt(count, "gone"));

    Assert.areEqual(count + 1, one?.details.length);
    Assert.areEqual(`${count}:one,${count + 1}:late,${count + 2}:Another needle,${count + 3}:Explore`,
      added?.details.slice(count).map(t => `${t.sequence}:${t.text}`).join());
    Assert.areEqual("", rows);
    Assert.areEqual(JSON.stringify(added?.toJson()), stored);
    Assert.isNull(gone);
  }

  @TestMethod
  public async stillKnowsAnEndedReplyAsSavedAfterANoteWhileItsSubAgentRuns(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const ended = (await OpenReply.createAsync(host)).withStatus(MessageStatus.Completed, "t2");
    await host.messages.updateAsync(ended);

    const noted = await host.messages.appendEndedAsync(ended, MessageTableTests.noteAt(ended.details.length, "one"));

    Assert.isTrue(!Object.isNull(noted) && await host.messages.isSavedAsync(noted));
    Assert.isFalse(await host.messages.isSavedAsync(ended));
  }

  @TestMethod
  @TestData(false, "nothing", true)
  @TestData(false, "whole", true)
  @TestData(false, "note", false)
  @TestData(false, "deleted", false)
  @TestData(true, "nothing", true)
  @TestData(true, "whole", true)
  @TestData(true, "note", false)
  @TestData(true, "deleted", false)
  public async savesAnEndedRepliesStepOnlyOverTheReplyItWasAddedTo(isDone: boolean, change: string, isUpdated: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await OpenReply.createAsync(host);
    const ended = (isDone ? OpenReply.withSubAgentDone(reply) : reply).withStatus(MessageStatus.Completed, "t2");
    await host.messages.updateAsync(ended);
    if (change === "note")
      await host.messages.updateFoundAsync(ended.withDetail(MessageTableTests.noteAt(ended.details.length, "one")));
    else
      await MessageTableTests.changeAsync(host, ended, change);
    const before = await host.messages.findAsync(ended.id);
    const next = OpenReply.withStep(ended, "next");

    Assert.areEqual(isUpdated, await host.messages.updateHeldAsync(next, ended, false));
    Assert.areEqual(JSON.stringify(isUpdated ? next.toJson() : before?.toJson()), JSON.stringify((await host.messages.findAsync(ended.id))?.toJson()));
  }

  private static noteAt(sequence: number, text: string): MessageDetail {
    return new MessageDetail(sequence, DetailKind.Note, text, { source: Resources.taskEndedSource }, "t3");
  }

  private static async changeAsync(host: CoreHost, reply: Message, change: string): Promise<void> {
    const table = host.context.messageTable;
    const connection = host.context.database.connection;
    switch (change) {
      case "sizes": await host.messages.addPictureSizesAsync(reply.id, []); break;
      case "whole": await host.messages.updateFoundAsync(reply); break;
      case "sessions": await table.executeAsync(new MessageQuery(Resources.updateMessageCheckpoint, ["c1", reply.id], MessageReach.all)); break;
      case "value": await table.bringBackAsync(reply.id, "none", null); break;
      case "another chat": await connection.runInTransactionAsync(t => table.deleteByChatAsync("another", t)); break;
      case "deleted": await connection.runInTransactionAsync(t => table.deleteByChatAsync(reply.chatId, t)); break;
      case "row": await connection.executeAsync(new SqlQuery("DELETE FROM messages WHERE id = ?", [reply.id])); break;
      default: break;
    }
  }

  private static async listStatementsAsync(host: CoreHost): Promise<readonly string[]> {
    using trap = new StatementTrap(host.context.database.connection);
    await host.messages.findAsync(OpenReply.ID);
    return trap.statements;
  }

  private static async findAsync(messages: MessagesService): Promise<string> {
    return JSON.stringify((await messages.findAsync(OpenReply.ID))?.toJson());
  }

  private static async storeWholeAsync(host: CoreHost, reply: Message): Promise<void> {
    await host.context.database.connection.runInTransactionAsync(t => host.messages.updateAsync(reply, t));
    await host.messages.updateAsync(reply);
  }

  private static copyStopped(host: CoreHost, name: string): string {
    const folder = join(host.directory.path, name);
    MessageTableTests.copyFiles(host.directory.path, folder);
    return folder;
  }

  private static copyFiles(from: string, to: string): void {
    mkdirSync(to);
    for (const name of [TestDatabase.FILE_NAME, `${TestDatabase.FILE_NAME}-wal`].filter(t => existsSync(join(from, t))))
      copyFileSync(join(from, name), join(to, name));
  }

  private static async startAsync(folder: string): Promise<string> {
    await using context = await TestDatabase.openAsync(folder);
    const rows = await OpenReply.readRowsAsync(context);
    const open = (await new MessagesService(context).listOpenAsync()).map(t => JSON.stringify(t.toJson())).join();
    return [rows, open, await OpenReply.readStoredAsync(context), await OpenReply.readRowsAsync(context)].join("|");
  }
}
