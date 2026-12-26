/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { DefaultNotes } from "@noldova/teamrun.core";
import { Harness, MethodName, Request, Teammate, TeammateCreateParams, TeammateIdParams } from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";

@TestClass
export class TurnMemoriesTests {
  private static readonly note: string = join("projects", "app", "memory", "MEMORY.md");
  private static readonly written: Date = new Date("2026-12-01T10:00:00.000Z");

  @TestMethod
  public async givesTheFirstTeammateACopyOfTheNotesKeptWithoutOneAndNoLaterOrTemporaryOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = (await host.createProviderAsync()).id;
    const kept = TurnMemoriesTests.keep(host);

    await TurnMemoriesTests.createAsync(host, "Check", provider, true);
    const alice = await TurnMemoriesTests.createAsync(host, "Alice", provider, false);
    await TurnMemoriesTests.createAsync(host, "Bob", provider, false);

    const root = join(host.context.dataDirectory, "memory");
    const copy = join(root, alice.id, TurnMemoriesTests.note);
    Assert.areEqual("- Uses tabs\n,- Uses tabs\n", [readFileSync(copy, "utf8"), readFileSync(kept, "utf8")].join());
    Assert.areEqual(TurnMemoriesTests.written.getTime(), statSync(copy).mtime.getTime());
    Assert.areEqual([alice.id, "default"].join(), readdirSync(root).toSorted().join());
  }

  @TestMethod
  public async makesTheFirstTeammateWithoutACopyWhenNothingWasKeptAndSaysNothing(): Promise<void> {
    await using host = await CoreHost.createAsync();

    await TurnMemoriesTests.createAsync(host, "Alice", (await host.createProviderAsync()).id, false);

    Assert.areEqual(0, TurnMemoriesTests.told(host).length);
  }

  @TestMethod
  public async givesTheNotesOnlyOnceAmongTeammatesMadeAtTheSameTimeAndAfterADeletion(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = (await host.createProviderAsync()).id;
    TurnMemoriesTests.keep(host);

    const made = await Promise.all(["Alice", "Bob"].map(t => TurnMemoriesTests.createAsync(host, t, provider, false)));
    const copies = made.filter(t => existsSync(join(host.context.dataDirectory, "memory", t.id)));
    for (const teammate of made)
      await host.teammates.deleteAsync(new TeammateIdParams(teammate.id));
    const cleo = await TurnMemoriesTests.createAsync(host, "Cleo", provider, false);

    Assert.areEqual(1, copies.length);
    Assert.isFalse(existsSync(join(host.context.dataDirectory, "memory", cleo.id)));
  }

  @TestMethod
  public async keepsTheNotesWaitingWhenTheyCannotBeCopied(): Promise<void> {
    await using host = await CoreHost.createAsync();
    TurnMemoriesTests.keep(host);
    const notes = new DefaultNotes(host.context);
    const unusable = "a\0b";
    await host.context.database.connection.runInTransactionAsync(t => notes.claimAsync(unusable, t));

    await host.engine.passOnNotesAsync();

    Assert.areEqual(unusable, await notes.findWaitingAsync());
    Assert.areEqual("default", readdirSync(join(host.context.dataDirectory, "memory")).join());
  }

  @TestMethod
  public async makesACopyThatARestartCutOffAtTheNextStart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = (await host.createProviderAsync()).id;
    TurnMemoriesTests.keep(host);
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, provider, Harness.Provider, null, null));
    const root = join(host.context.dataDirectory, "memory");
    writeFileSync(join(root, `${alice.id}.partial`), "Half a copy");

    await host.engine.reconcileAsync();
    const copy = join(root, alice.id, TurnMemoriesTests.note);
    const first = readFileSync(copy, "utf8");
    writeFileSync(copy, "- Its own\n");
    await host.engine.reconcileAsync();

    Assert.areEqual("- Uses tabs\n,- Its own\n", [first, readFileSync(copy, "utf8")].join());
    Assert.areEqual([alice.id, "default"].toSorted().join(), readdirSync(root).toSorted().join());
  }

  @TestMethod
  public async leavesTheNotesATeammateHasWrittenItself(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = (await host.createProviderAsync()).id;
    TurnMemoriesTests.keep(host);
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, provider, Harness.Provider, null, null));
    const own = join(host.context.dataDirectory, "memory", alice.id);
    mkdirSync(own);

    await host.engine.passOnNotesAsync();

    Assert.areEqual(0, readdirSync(own).length);
    Assert.isNull(await new DefaultNotes(host.context).findWaitingAsync());
  }

  private static keep(host: CoreHost): string {
    const file = join(host.context.dataDirectory, "memory", "default", TurnMemoriesTests.note);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, "- Uses tabs\n");
    utimesSync(file, TurnMemoriesTests.written, TurnMemoriesTests.written);
    return file;
  }

  private static told(host: CoreHost): readonly string[] {
    return host.log.lines.filter(t => t.startsWith("The first teammate "));
  }

  private static async createAsync(host: CoreHost, name: string, providerId: string, temporary: boolean): Promise<Teammate> {
    const params = { ...new TeammateCreateParams(name, null, providerId, Harness.Provider, null, null).toJson(), ...temporary ? { temporary } : {} };
    const response = await host.dispatcher.dispatch(new Request("r", MethodName.TeammateCreate, params));
    return Teammate.fromJson(JsonReader.toJsonValue(response.payload));
  }
}
