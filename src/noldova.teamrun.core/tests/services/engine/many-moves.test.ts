/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SqlTransaction } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Resources, StepPace, UsageLimit } from "@noldova/teamrun.core";
import { type Chat, DetailKind, Harness, Message, MessageAuthor, MessageDetail, MessageSendParams, MessageStatus, ObservedSettings,
  Provenance, RequestedSettings, TeammateCreateParams, TeammateFallback, TeammateUpdateParams } from "@noldova/teamrun.protocol";

import { ChangeSignal } from "../../fixtures/change-signal.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { WorkInTurns } from "../../fixtures/work-in-turns.fixture.js";

@TestClass
export class ManyMovesTests {
  private static readonly chats: number = 10;
  private static readonly replies: number = 300;
  private static readonly time: string = "2026-01-01T00:00:00.000Z";

  @TestMethod
  public async takesTurnsWhenManyTeammatesWithLongChatsMoveAtOnce(): Promise<void> {
    const alone = await ManyMovesTests.moveAsync(1);
    const together = await ManyMovesTests.moveAsync(ManyMovesTests.chats);

    Assert.isTrue(alone.mostStatements > 0 && alone.mostCharacters > 0);
    Assert.isTrue(together.mostStatements < alone.mostStatements * 2,
      `${together.mostStatements} statements in one turn, ${alone.mostStatements} for one chat`);
    Assert.isTrue(together.mostCharacters < alone.mostCharacters * 2,
      `${together.mostCharacters} characters read in one turn, ${alone.mostCharacters} for one chat`);
  }

  @TestMethod
  public async takesTurnsWhenTheRepliesStartWhileOtherWorkHoldsTheDatabase(): Promise<void> {
    const alone = await ManyMovesTests.moveAsync(1);
    const together = await ManyMovesTests.moveAsync(ManyMovesTests.chats, true);

    Assert.isTrue(together.mostStatements < alone.mostStatements * 2,
      `${together.mostStatements} statements in one turn, ${alone.mostStatements} for one chat`);
    Assert.isTrue(together.mostCharacters < alone.mostCharacters * 2,
      `${together.mostCharacters} characters read in one turn, ${alone.mostCharacters} for one chat`);
  }

  private static async sendWhileHeldAsync(host: CoreHost, paths: readonly string[], sends: readonly MessageSendParams[]): Promise<void> {
    const before = host.folderStat.paths.length;
    for (const path of paths)
      host.folderStat.hold(path);
    await ManyMovesTests.sendAsync(host, sends);
    while (host.folderStat.paths.length < before + paths.length)
      await ChangeSignal.next();
    const held = Promise.withResolvers<void>();
    const holding = host.context.database.connection.runInTransactionAsync(() => held.promise);
    for (const path of paths)
      host.folderStat.release(path, true);
    for (let turn = 0; turn < paths.length * 4; turn++)
      await StepPace.yieldAsync();
    held.resolve();
    await holding;
  }

  private static async sendAsync(host: CoreHost, sends: readonly MessageSendParams[]): Promise<void> {
    await Promise.all(sends.map(t => host.engine.sendAsync(t)));
  }

  private static async moveAsync(chats: number, isHeld: boolean = false): Promise<WorkInTurns> {
    await using host = await CoreHost.createAsync();
    const work = await host.createProviderAsync("fake", "Work");
    const spare = await host.createProviderAsync("fake", "Spare");
    const sends: MessageSendParams[] = [];
    const paths: string[] = [];
    for (let index = 0; index < chats; index++) {
      const project = await host.openProjectAsync(`site${index}`);
      paths.push(project.rootPath);
      const chat = await host.createChatAsync(project);
      const created = await host.teammates.createAsync(
        new TeammateCreateParams(`Bob${index}`, "Implement carefully", work.id, Harness.Provider, "model-b", "low"));
      const fallbacks = [new TeammateFallback(spare.id, "fake-small", "low")];
      await host.teammates.updateAsync(TeammateUpdateParams.of(created.id, { sustain: true, fallbacks }));
      await host.context.database.connection.runInTransactionAsync(t => ManyMovesTests.fillAsync(host, chat, t));
      sends.push(new MessageSendParams(chat.id, `@Bob${index} go on`, null, null, [], [created.id]));
    }
    host.adapter.limits.set(work.id, new UsageLimit(new Date(host.timer.now() + 3_600_000).toISOString()));

    const turns = new WorkInTurns(host.context.database.connection);
    await (isHeld ? ManyMovesTests.sendWhileHeldAsync(host, paths, sends) : ManyMovesTests.sendAsync(host, sends));
    await host.engine.waitForIdle();
    turns.end();

    const answered = host.adapter.requests.filter(t => t.provider?.id === spare.id);
    Assert.areEqual(chats, answered.length);
    const newest = `src/${ManyMovesTests.replies - 1}.ts`;
    Assert.isTrue(answered.every(t => t.prompt.includes(newest)));
    return turns;
  }

  private static async fillAsync(host: CoreHost, chat: Chat, transaction: SqlTransaction): Promise<void> {
    for (let index = 0; index < ManyMovesTests.replies; index++) {
      const asked = new Message(`${chat.id}-${index}-u`, chat.id, index * 2, MessageAuthor.User, null, MessageStatus.Completed,
        [new MessageDetail(0, DetailKind.Text, "Look at the next part, please.", null, ManyMovesTests.time)], null, ManyMovesTests.time, null,
        ManyMovesTests.time);
      const line = `{"path":"src/${index}.ts","text":"Read \`value\` from \`compute(first, second)\`."},`;
      await host.messages.insertAsync(asked, transaction);
      await host.messages.insertAsync(new Message(`${chat.id}-${index}-r`, chat.id, index * 2 + 1, MessageAuthor.Provider, asked.id, MessageStatus.Completed,
        [new MessageDetail(0, DetailKind.Text, "I look at the next file now.", null, ManyMovesTests.time),
          new MessageDetail(1, DetailKind.Command, ["grep -rn value src", line.repeat(300)].join(Resources.lineSeparator), null, ManyMovesTests.time)],
        new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false),
        ManyMovesTests.time, null, ManyMovesTests.time), transaction);
    }
  }
}
