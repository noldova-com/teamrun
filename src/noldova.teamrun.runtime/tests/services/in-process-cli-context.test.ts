/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { CliCommandResult, type ICliCommandHandler } from "@noldova/desktop.cli";
import type { IModuleSecrets } from "@noldova/desktop.runtime";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { InProcessCliContext, RuntimePartException } from "@noldova/teamrun.runtime";

import { RecordingMethod } from "../fixtures/recording-method.fixture.js";

class SavedSecrets implements IModuleSecrets {
  private readonly saved: Map<string, string>;

  public constructor(saved: Map<string, string>) {
    this.saved = saved;
  }

  public saveAsync(name: string, value: string): Promise<void> {
    this.saved.set(name, value);

    return Promise.resolve();
  }

  public readAsync(): Promise<never> {
    return Promise.reject(new Error("The command line never reads a secret back."));
  }

  public removeAsync(name: string): Promise<void> {
    this.saved.delete(name);

    return Promise.resolve();
  }

  public isSetAsync(name: string): Promise<boolean> {
    return Promise.resolve(this.saved.has(name));
  }
}

class ListingCommand implements ICliCommandHandler {
  public handleAsync(): Promise<CliCommandResult> {
    return Promise.resolve(new CliCommandResult(null, "(none)"));
  }
}

@TestClass
export class InProcessCliContextTests {
  @TestMethod
  public async keepsTheCommandsAndRunsTheirRequestsThroughTheRuntimePartsMethods(): Promise<void> {
    const handler = RecordingMethod.answering(["p1"]);
    const context = new InProcessCliContext("teamrun", new Map([["teamrun.projectList", handler]]), new SavedSecrets(new Map()));
    const command = new ListingCommand();
    const signal = new AbortController().signal;

    context.registerCommand("teamrun.listProjects", command);
    const answer = await context.requestAsync("teamrun.projectList", { all: true }, signal);

    Assert.areEqual("teamrun", context.moduleId);
    Assert.areEqual(command, context.commands.get("teamrun.listProjects"));
    Assert.areEqual(JSON.stringify(["p1"]), JSON.stringify(answer));
    Assert.areEqual(JSON.stringify([["teamrun.tools", { all: true }, 0]]), JSON.stringify(handler.requests.map(t => [t.client, t.payload, t.connection])));
    const [request] = handler.requests;
    Assert.isDefined(request);
    Assert.areEqual(signal, request.signal);
  }

  @TestMethod
  public async refusesAMethodThePartDoesNotRegister(): Promise<void> {
    const context = new InProcessCliContext("teamrun", new Map(), new SavedSecrets(new Map()));

    const refused = await Assert.throwsAsync(() => context.requestAsync("teamrun.missing", null, new AbortController().signal), RuntimePartException);

    Assert.areEqual("TeamRun's tools reached for the method teamrun.missing, which the runtime part doesn't register.", refused.message);
  }

  @TestMethod
  public async savesRemovesAndChecksTheCommandsSecretsInTheRuntimePartsOwn(): Promise<void> {
    const saved = new Map<string, string>();
    const context = new InProcessCliContext("teamrun", new Map(), new SavedSecrets(saved));
    const signal = new AbortController().signal;

    await context.secrets.saveAsync("teamrun.token", "t1", signal);
    const isSaved = await context.secrets.isSetAsync("teamrun.token", signal);
    await context.secrets.removeAsync("teamrun.token", signal);

    Assert.isTrue(isSaved);
    Assert.isFalse(await context.secrets.isSetAsync("teamrun.token", signal));
    Assert.areEqual(0, saved.size);
    Assert.isFalse("readAsync" in context.secrets);
  }

  @TestMethod
  public async refusesEachSecretCallOfACommandWhoseSignalIsAborted(): Promise<void> {
    const saved = new Map([["teamrun.token", "t1"]]);
    const context = new InProcessCliContext("teamrun", new Map(), new SavedSecrets(saved));
    const aborted = AbortSignal.abort();

    await Assert.throwsAsync(() => context.secrets.saveAsync("teamrun.other", "t2", aborted), Error);
    await Assert.throwsAsync(() => context.secrets.removeAsync("teamrun.token", aborted), Error);
    await Assert.throwsAsync(() => context.secrets.isSetAsync("teamrun.token", aborted), Error);

    Assert.areEqual(JSON.stringify([["teamrun.token", "t1"]]), JSON.stringify([...saved]));
  }
}
