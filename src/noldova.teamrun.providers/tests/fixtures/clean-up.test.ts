/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync } from "node:fs";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { StartedProcess } from "@noldova/teamrun.providers";

import { CleanUp } from "./clean-up.fixture.js";
import { CodexTestHost } from "./codex-test-host.fixture.js";
import { OpenPrograms } from "./open-programs.fixture.js";
import { SharedChat } from "./shared-chat.fixture.js";

@TestClass
export class CleanUpTests {
  private static readonly UNCLOSED: string = "The clean-up waited 20 ms for programs to close: codex app-server (no process number, not asked to stop)";

  @TestMethod
  public async runsEveryStepInOrderAndPassesOnTheOneFailureItself(): Promise<void> {
    const failure = new Error("Codex still runs.");
    const steps: string[] = [];

    const thrown = await Assert.throwsAsync(() => CleanUp.runAsync(() => Promise.reject(failure), async () => {
      await Promise.resolve();
      steps.push("server");
    }, () => {
      steps.push("folder");
    }), Error);
    await CleanUp.runAsync(() => {
      steps.push("clean");
    });

    Assert.isTrue(failure === thrown);
    Assert.areEqual("server,folder,clean", steps.join());
  }

  @TestMethod
  public async namesEveryFailureFirstOneFirst(): Promise<void> {
    const thrown = await Assert.throwsAsync(() => CleanUp.runAsync(() => Promise.reject(new Error("Codex still runs.")), () => {
      throw new Error("The folder is in use.");
    }), AggregateError);

    Assert.areEqual("Error: Codex still runs.\nError: The folder is in use.", thrown.message);
    Assert.areEqual(2, thrown.errors.length);
  }

  @TestMethod
  public async closesASharedChatsServerAndFoldersWhenItsProgramsDoNotClose(): Promise<void> {
    const chat = await SharedChat.startAsync();
    const { address } = chat.server;
    const wasListening = (await fetch(`${address}/v1/models`)).ok;
    chat.starter.closedAsync = CleanUpTests.neverClosed();

    const thrown = await Assert.throwsAsync(() => chat[Symbol.asyncDispose](), Error);

    Assert.areEqual(CleanUpTests.UNCLOSED, thrown.message);
    Assert.isTrue(wasListening);
    await Assert.throwsAsync(() => fetch(`${address}/v1/models`), TypeError);
    Assert.areEqual("false,false", [chat.directory.path, chat.models.path].map(t => String(existsSync(t))).join());
  }

  @TestMethod
  public async reportsStopsAndProgramsThatDoNotEndTogetherAndClosesTheServer(): Promise<void> {
    const chat = await SharedChat.startAsync();
    const { address } = chat.server;
    chat.starter.stoppedAsync = () => Promise.reject(new Error("The stops didn't end."));
    chat.starter.closedAsync = CleanUpTests.neverClosed();

    const thrown = await Assert.throwsAsync(() => chat[Symbol.asyncDispose](), AggregateError);

    Assert.areEqual(`Error: The stops didn't end.\nError: ${CleanUpTests.UNCLOSED}`, thrown.message);
    await Assert.throwsAsync(() => fetch(`${address}/v1/models`), TypeError);
  }

  @TestMethod
  public async removesAHostsFolderWhenItsProgramsDoNotClose(): Promise<void> {
    const host = new CodexTestHost();
    host.programs.closedAsync = CleanUpTests.neverClosed();

    const thrown = await Assert.throwsAsync(() => host[Symbol.asyncDispose](), Error);

    Assert.areEqual(CleanUpTests.UNCLOSED, thrown.message);
    Assert.isFalse(existsSync(host.directory.path));
  }

  private static neverClosed(): () => Promise<void> {
    const open = new OpenPrograms(20);
    open.add(new StartedProcess(), "codex", ["app-server"]);
    return () => open.closedAsync();
  }
}
