/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { request } from "node:http";

import { RealCodex } from "./real-codex.fixture.js";

@TestClass
export class RealCodexTests {
  @TestMethod
  public async refusesToStartWithTheFirstErrorWhenItsPortIsTaken(): Promise<void> {
    await using codex = await RealCodex.start();
    const { port } = codex;

    const error = await RealCodex.start(port).then(() => null, (t: unknown) => String(t));
    await codex.closeAsync(true);

    Assert.isTrue(error?.includes("EADDRINUSE") ?? false, String(error));
  }

  @TestMethod
  public async namesARefusedAddressAndTheStepsWhenATurnFailsOrDoesNotEndInTime(): Promise<void> {
    await using codex = await RealCodex.start();
    const asked = request({ host: "127.0.0.1", port: codex.port, method: "CONNECT", path: "github.com:443" });
    const refused = once(asked, "connect");
    asked.end();
    await refused;

    const failed = await codex.stepAsync("the first turn", Promise.reject(new Error("Codex is offline.")), 20_000, 25_000).then(() => null, (t: unknown) => String(t));
    const late = await codex.stepAsync("the wake", new Promise<void>(() => undefined), 1, 25_000).then(() => null, (t: unknown) => String(t));
    await codex.closeAsync(true);

    Assert.areEqual("github.com:443", codex.asked.join());
    Assert.isTrue(failed?.startsWith("Error: the first turn failed: Error: Codex is offline. {\"asked\":[\"github.com:443\"]") ?? false, String(failed));
    Assert.isTrue(late?.startsWith("Error: the wake had not ended after 1 ms: ") ?? false, String(late));
    for (const step of ["refused github.com:443", "the first turn", "the wake"])
      Assert.isTrue(late?.includes(` ms ${step}"`) ?? false, String(late));
  }

  @TestMethod
  @TestData(1, 25_000)
  @TestData(20_000, 1)
  public async endsAStepAtItsOwnLimitOrAtTheTestsWhicheverComesFirst(limit: number, by: number): Promise<void> {
    await using codex = await RealCodex.start();

    const late = await codex.stepAsync("the wake", new Promise<void>(() => undefined), limit, by).then(() => null, (t: unknown) => String(t));
    await codex.closeAsync(true);

    Assert.isTrue(late?.startsWith("Error: the wake had not ended after 1 ms: ") ?? false, String(late));
  }

  @TestMethod
  public async removesItsFolderWhenTheTestLeavesBeforeItStartsCodex(): Promise<void> {
    const paths: string[] = [];
    {
      await using codex = await RealCodex.start();
      paths.push(codex.host.directory.path);
      Assert.isTrue(existsSync(codex.host.directory.path));
    }

    Assert.areEqual("false", paths.map(t => String(existsSync(t))).join());
  }

  @TestMethod
  public async doesNotCloseCodexAgainAfterACloseThatFailed(): Promise<void> {
    let closes = 0;
    {
      await using codex = await RealCodex.start();
      const { directory, programs } = codex.host;
      programs.closedAsync = () => {
        closes += 1;
        directory[Symbol.dispose]();
        return Promise.reject(new Error("Codex still runs."));
      };
      await codex.closeAsync(false);
    }

    Assert.areEqual(1, closes);
  }

  @TestMethod
  public async keepsTheTestsOwnFailureWhenCodexDoesNotCloseEither(): Promise<void> {
    await using codex = await RealCodex.start();
    const { programs } = codex.host;
    const closedAsync = programs.closedAsync.bind(programs);
    programs.closedAsync = () => Promise.reject(new Error("Codex still runs."));

    await codex.closeAsync(false);
    const closed = await codex.closeAsync(true).then(() => null, (t: unknown) => String(t));
    programs.closedAsync = closedAsync;
    await codex.closeAsync(true);

    Assert.isTrue(closed?.startsWith("Error: Codex's close failed: Error: Codex still runs. ") ?? false, String(closed));
  }
}
