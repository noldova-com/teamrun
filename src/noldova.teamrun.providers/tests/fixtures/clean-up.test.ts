/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync } from "node:fs";

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { StartedProcess } from "@noldova/teamrun.providers";

import { CleanUp } from "./clean-up.fixture.js";
import { CodexTestHost } from "./codex-test-host.fixture.js";
import { OpenPrograms } from "./open-programs.fixture.js";
import { PiTestHost } from "./pi-test-host.fixture.js";
import { SharedChat } from "./shared-chat.fixture.js";
import { WaitingCodex } from "./waiting-codex.fixture.js";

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

  @TestMethod
  public async reportsAStopThatFailedWithNoProgramLeftOpen(): Promise<void> {
    const codex = new CodexTestHost();
    codex.createAdapter().shutdown = () => Promise.reject(new Error("Codex's stop failed."));
    const pi = new PiTestHost();
    pi.createAdapter().shutdown = () => Promise.reject(new Error("Pi's stop failed."));

    const failures = [await Assert.throwsAsync(() => codex[Symbol.asyncDispose](), Error), await Assert.throwsAsync(() => pi[Symbol.asyncDispose](), Error)];

    Assert.areEqual("The stop of adapter 1 failed: Error: Codex's stop failed.|The stop of adapter 1 failed: Error: Pi's stop failed.",
      failures.map(t => t.message).join("|"));
    Assert.areEqual("false,false", [codex.directory.path, pi.directory.path].map(t => String(existsSync(t))).join());
  }

  @TestMethod
  @TestData(0, 1)
  @TestData(1, 0)
  public async namesTheStopThatFailedAndTheOneThatHangsAndRemovesTheHostsFolder(failed: number, held: number): Promise<void> {
    const host = new CodexTestHost();
    const open = new OpenPrograms(20);
    const adapters = [host.createAdapter(), host.createAdapter()];
    const failure = new Error("Codex still runs.");
    for (const [index, adapter] of adapters.entries())
      adapter.shutdown = () => index === failed ? Promise.reject(failure) : Promise.withResolvers<void>().promise;
    host.programs.stoppedAsync = stops => open.stoppedAsync(stops);

    const thrown = await Assert.throwsAsync(() => host[Symbol.asyncDispose](), AggregateError);

    const [first] = thrown.errors;
    Assert.isInstanceOf(first, Error);
    Assert.isTrue(first.cause === failure);
    Assert.areEqual(`Error: The stop of adapter ${failed + 1} failed: Error: Codex still runs.\n`
      + `Error: The stop of adapter ${held + 1} didn't end within 20 ms; open programs: none`, thrown.message);
    Assert.isFalse(existsSync(host.directory.path));
  }

  @TestMethod
  public async namesBothStopsOfOneBatchThatFailed(): Promise<void> {
    const failures = [new Error("Codex still runs."), new Error("The client still runs.")];

    const thrown = await Assert.throwsAsync(() => new OpenPrograms(20).stoppedAsync(CleanUp.stops([Promise.reject(failures[0])],
      [Promise.reject(failures[1])])), AggregateError);

    Assert.areEqual("Error: The stop of adapter 1 failed: Error: Codex still runs.\nError: The stop of client 1 failed: Error: The client still runs.",
      thrown.message);
    CleanUpTests.assertCauses(failures, thrown.errors);
  }

  @TestMethod
  public async namesBothStopsThatFailedAndBothThatHang(): Promise<void> {
    const failures = [new Error("Codex still runs."), new Error("The client still runs.")];
    const held = Promise.withResolvers<void>().promise;

    const thrown = await Assert.throwsAsync(() => new OpenPrograms(20).stoppedAsync(CleanUp.stops([held, Promise.reject(failures[0])],
      [Promise.reject(failures[1]), held])), AggregateError);

    Assert.areEqual("Error: The stop of adapter 2 failed: Error: Codex still runs.\nError: The stop of client 1 failed: Error: The client still runs.\n"
      + "Error: The stop of adapter 1, client 2 didn't end within 20 ms; open programs: none", thrown.message);
    CleanUpTests.assertCauses(failures, thrown.errors.slice(0, 2));
  }

  @TestMethod
  public async closesAWaitingCodexsServerAndFolderWhenItsReleaseFailsAndItsStopDoesNotEnd(): Promise<void> {
    const codex = await WaitingCodex.startAsync(false);
    const { address } = codex.model;
    const open = new OpenPrograms(20);
    codex.endCommand = () => {
      throw new Error("The release failed.");
    };
    codex.adapter.shutdown = () => Promise.withResolvers<void>().promise;
    codex.host.programs.stoppedAsync = stops => open.stoppedAsync(stops);

    const thrown = await Assert.throwsAsync(() => codex[Symbol.asyncDispose](), AggregateError);

    Assert.areEqual("Error: The release failed.\nError: The stop of adapter 1 didn't end within 20 ms; open programs: none", thrown.message);
    await Assert.throwsAsync(() => fetch(`${address}/v1/models`), TypeError);
    Assert.isFalse(existsSync(codex.host.directory.path));
  }

  private static assertCauses(causes: readonly Error[], errors: readonly unknown[]): void {
    Assert.areEqual(causes.length, errors.length);
    for (const [index, error] of errors.entries()) {
      Assert.isInstanceOf(error, Error);
      Assert.isTrue(error.cause === causes[index]);
    }
  }

  private static neverClosed(): () => Promise<void> {
    const open = new OpenPrograms(20);
    open.add(new StartedProcess(), "codex", ["app-server"]);
    return () => open.closedAsync();
  }
}
