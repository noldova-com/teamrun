/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, readdirSync, readFileSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Harness, MethodName, Request, Teammate, TeammateCreateParams } from "@noldova/teamrun.protocol";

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

    const check = await TurnMemoriesTests.createAsync(host, "Check", provider, true);
    const alice = await TurnMemoriesTests.createAsync(host, "Alice", provider, false);
    const bob = await TurnMemoriesTests.createAsync(host, "Bob", provider, false);

    const root = join(host.context.dataDirectory, "memory");
    const copy = join(root, alice.id, TurnMemoriesTests.note);
    Assert.areEqual("- Uses tabs\n,- Uses tabs\n", [readFileSync(copy, "utf8"), readFileSync(kept, "utf8")].join());
    Assert.areEqual(TurnMemoriesTests.written.getTime(), statSync(copy).mtime.getTime());
    Assert.areEqual([alice.id, "default"].join(), readdirSync(root).toSorted().join());
    Assert.isTrue(check.temporary && check.id < alice.id && alice.id < bob.id);
  }

  @TestMethod
  public async makesTheFirstTeammateWithoutACopyWhenNothingWasKeptAndSaysNothing(): Promise<void> {
    await using host = await CoreHost.createAsync();

    await TurnMemoriesTests.createAsync(host, "Alice", (await host.createProviderAsync()).id, false);

    Assert.areEqual(0, TurnMemoriesTests.told(host).length);
  }

  @TestMethod
  public async logsACopyThatFailsAndGoesOn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    TurnMemoriesTests.keep(host);

    await host.engine.passOnNotesAsync(new Teammate("\0", "Alice", null, "p1", Harness.Provider, null, null, "t", "t"));

    Assert.areEqual(1, TurnMemoriesTests.told(host).length);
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
