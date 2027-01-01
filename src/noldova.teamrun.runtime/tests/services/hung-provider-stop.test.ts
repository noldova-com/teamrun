/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { DataSource, DbContextOptionsBuilder } from "@noldova/context.data";
import type { JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ShellClients } from "@noldova/desktop.protocol";
import { ProcessSupervisor, RequestContext } from "@noldova/desktop.runtime";
import { DatabaseContext, MessagesService, ProviderKindRegistry, Resources as CoreResources } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import { Harness, type Message, MessageListParams, MessageSendParams, MessageStatus, ProviderCreateParams,
  TeammateCreateParams } from "@noldova/teamrun.protocol";
import { HostedMigrations, ModuleDatabaseProvider, Resources, RuntimePart } from "@noldova/teamrun.runtime";

import { BoundedWait } from "../fixtures/bounded-wait.fixture.js";
import { CheckpointsModule } from "../fixtures/checkpoints-module.fixture.js";
import { GivenRegistries } from "../fixtures/given-registries.fixture.js";
import { IdentifiedResult } from "../fixtures/identified-result.fixture.js";
import { LateEndingAdapter } from "../fixtures/late-ending-adapter.fixture.js";
import { MemoryModuleDatabase } from "../fixtures/memory-module-database.fixture.js";
import { OpenShellDatabase } from "../fixtures/open-shell-database.fixture.js";
import { RecordingOutput } from "../fixtures/recording-output.fixture.js";
import { RecordingPartContext } from "../fixtures/recording-part-context.fixture.js";
import { SilentAgent } from "../fixtures/silent-agent.fixture.js";
import { SilentRegistries } from "../fixtures/silent-registries.fixture.js";
import { TemporaryDirectory } from "../fixtures/temporary-directory.fixture.js";
import { TestProgram } from "../fixtures/test-program.fixture.js";

@TestClass
export class HungProviderStopTests {
  @TestMethod
  @TestData("grok", true)
  @TestData("grok", false)
  @TestData("codex", true)
  @TestData("codex", false)
  public async endsTheProgramsOfAProviderThatNeverAnswersTheStopAndKeepsWhatItsReplyWrote(kind: string, isUpdate: boolean): Promise<void> {
    using directory = new TemporaryDirectory();
    await using shell = await OpenShellDatabase.openAsync();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const programs = directory.resolve("programs.txt");
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const timer = new ManualTimer();
    const supervisor = ProcessSupervisor.create(shell.database, process.platform, process.env, new RecordingOutput());
    context.startProcess = request => supervisor.startAsync("teamrun", request);
    const part = new RuntimePart(new SilentRegistries(kind, directory, programs), "1.2.3", undefined, undefined, timer);
    await part.activateAsync(context);
    const chatId = await HungProviderStopTests.sendAsync(context, kind, directory);

    try {
      const listed = new MessageListParams(chatId, null).toJson();
      await HungProviderStopTests.untilAsync(async () => TestProgram.readIds(programs).length === 2
        && JSON.stringify(await HungProviderStopTests.callAsync(context, "teamrun.messageList", listed)).includes(SilentAgent.words));
      const ids = TestProgram.readIds(programs);
      if (isUpdate) {
        context.updates.answer("isPreparing", true);
        context.updates.raiseChanged();
      }
      let isOver = false;
      const ending = part.deactivateAsync().finally(() => {
        isOver = true;
      });
      await HungProviderStopTests.untilAsync(() => {
        timer.advance(Resources.repliesStopWait);
        return Promise.resolve(isOver);
      });
      await ending;
      await HungProviderStopTests.untilAsync(() => Promise.resolve(!ids.some(t => TestProgram.runs(t))));
    }
    finally {
      await supervisor.stopAllAsync();
    }

    const reply = (await HungProviderStopTests.readAsync(database, directory, chatId)).at(-1);
    const texts = reply?.details.map(t => t.text) ?? [];
    Assert.areEqual(isUpdate ? MessageStatus.Interrupted : MessageStatus.Cancelled, reply?.status);
    Assert.isTrue(texts.includes(SilentAgent.words), texts.join("|"));
    Assert.areEqual(isUpdate, texts.includes(CoreResources.replyInterruptedByUpdate));
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async letsAReplyEndByItselfUntilTheWaitIsOver(endsByItself: boolean): Promise<void> {
    using directory = new TemporaryDirectory();
    using database = new MemoryModuleDatabase(HostedMigrations.all);
    await using checkpoints = await CheckpointsModule.startAsync();
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const timer = new ManualTimer();
    const adapter = new LateEndingAdapter();
    const registry = new ProviderKindRegistry();
    registry.register(adapter);
    const part = new RuntimePart(new GivenRegistries(registry), "1.2.3", undefined, undefined, timer);
    await part.activateAsync(context);
    await HungProviderStopTests.sendAsync(context, adapter.descriptor.id, directory);
    await adapter.started.promise;

    const ending = part.deactivateAsync();
    await adapter.stopAsked.promise;
    timer.advance(Resources.repliesStopWait - 1);
    await new Promise(resolve => setImmediate(resolve));
    const shutdowns = adapter.shutdowns;
    if (endsByItself)
      adapter.endTurn();
    else
      timer.advance(1);
    await BoundedWait.endAsync(ending);

    Assert.areEqual(0, shutdowns);
    Assert.areEqual(1, adapter.shutdowns);
  }

  private static async sendAsync(context: RecordingPartContext, kind: string, directory: TemporaryDirectory): Promise<string> {
    const project = await HungProviderStopTests.idOfAsync(context, "teamrun.projectOpen", { rootPath: directory.path });
    const chat = await HungProviderStopTests.idOfAsync(context, "teamrun.chatCreate", { projectId: project, title: "Work" });
    const provider = await HungProviderStopTests.idOfAsync(context, "teamrun.providerCreate",
      new ProviderCreateParams(kind, "Work", directory.resolve("profiles", kind)).toJson());
    const teammate = await HungProviderStopTests.idOfAsync(context, "teamrun.teammateCreate",
      new TeammateCreateParams("Worker", null, provider, Harness.Provider, null, null).toJson());
    await HungProviderStopTests.callAsync(context, "teamrun.messageSend", new MessageSendParams(chat, "@Worker Begin", null, null, [], [teammate]).toJson());
    return chat;
  }

  private static async idOfAsync(context: RecordingPartContext, method: string, payload: JsonValue): Promise<string> {
    return IdentifiedResult.fromJson(await HungProviderStopTests.callAsync(context, method, payload)).id;
  }

  private static async callAsync(context: RecordingPartContext, method: string, payload: JsonValue): Promise<unknown> {
    const handler = context.methods.get(method);
    if (Object.isUndefined(handler))
      throw new Error(`The part did not register ${method}.`);
    return handler.handleAsync(new RequestContext(ShellClients.mainProcess, payload, new AbortController().signal, 1));
  }

  private static async readAsync(database: MemoryModuleDatabase, directory: TemporaryDirectory, chatId: string): Promise<readonly Message[]> {
    const options = new DbContextOptionsBuilder().use(new ModuleDatabaseProvider(database), new DataSource(Resources.dataSourceName, directory.path));
    await using context = DatabaseContext.attach(options, directory.path);
    return await new MessagesService(context).listAsync(new MessageListParams(chatId, null));
  }

  private static async untilAsync(isSoAsync: () => Promise<boolean>): Promise<void> {
    let isGivenUp = false;
    const waiting = async (): Promise<void> => {
      while (!isGivenUp && !await isSoAsync())
        await new Promise(resolve => setImmediate(resolve));
    };
    try {
      await BoundedWait.endAsync(waiting());
    }
    finally {
      isGivenUp = true;
    }
  }
}
