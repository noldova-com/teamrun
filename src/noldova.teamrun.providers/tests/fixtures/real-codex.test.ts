/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ProcessCommand } from "@noldova/teamrun.providers";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { request } from "node:http";

import { ProviderSandbox } from "./provider-sandbox.fixture.js";
import { RealCodex } from "./real-codex.fixture.js";
import { TemporaryDirectory } from "./temporary-directory.fixture.js";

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
  public async namesARefusedAddressAndTheStepsWhenATurnFails(): Promise<void> {
    await using codex = await RealCodex.start();
    const asked = request({ host: "127.0.0.1", port: codex.port, method: "CONNECT", path: "github.com:443" });
    const refused = once(asked, "connect");
    asked.end();
    await refused;

    const failed = await codex.stepAsync("the first turn", Promise.reject(new Error("Codex is offline."))).then(() => null, (t: unknown) => String(t));
    await codex.closeAsync(true);

    Assert.areEqual("github.com:443", codex.asked.join());
    Assert.isTrue(failed?.startsWith("Error: the first turn failed: Error: Codex is offline. {\"asked\":[\"github.com:443\"]") ?? false, String(failed));
    for (const step of ["refused github.com:443", "the first turn"])
      Assert.isTrue(failed?.includes(` ms ${step}"`) ?? false, String(failed));
    Assert.isTrue(codex.seen.includes(" ms the first turn failed: Error: Codex is offline.\""), codex.seen);
  }

  @TestMethod
  public async namesAStepThatTheEndOfAFailedRunCutsOffAndTheStepsBeforeIt(): Promise<void> {
    using directory = new TemporaryDirectory();
    using sandbox = new ProviderSandbox(directory);
    const url = new URL("./real-codex.fixture.js", import.meta.url).href;
    const script = `import { RealCodex } from ${JSON.stringify(url)};
      const codex = await RealCodex.start();
      await codex.stepAsync("the first turn", Promise.resolve());
      void codex.stepAsync("the wake", new Promise(() => undefined), () => " heard nothing");
      process.exit(1);`;
    const run = spawn(process.execPath, ["--input-type=module", "-e", script], { windowsHide: true, stdio: ["ignore", "ignore", "pipe"],
      cwd: directory.path, env: sandbox.environment });
    let errors = String.empty;
    run.stderr.setEncoding("utf8").on("data", (text: string) => errors += text);

    const [code] = await once(run, "close");

    Assert.areEqual(1, code);
    Assert.areEqual("A test still waited: the wake had not ended: {\"asked\":[],\"marks\":[\"the first turn\",\"the first turn ended\",\"the wake\"]} heard nothing\n",
      errors.replaceAll(/\d+ ms /g, String.empty));
  }

  @TestMethod
  public async endsAStepAtOnceWhenCodexFailsBeforeIt(): Promise<void> {
    await using codex = await RealCodex.start();
    const { host } = codex;
    using sandbox = new ProviderSandbox(host.directory);
    host.programs.wrap(sandbox).start(new ProcessCommand(process.execPath, ["-e", "console.error('no room'); process.exitCode = 3"]), sandbox.environment, null);

    const failed = await Assert.throwsAsync(() => codex.stepAsync("the wake", new Promise<void>(() => undefined)), Error);

    Assert.isTrue(failed.message.startsWith("the wake had not ended: "), failed.message);
    Assert.isTrue(failed.message.endsWith("The program ended first, with exit code 3. Its errors: no room"), failed.message);
    Assert.isTrue(codex.seen.endsWith("The program ended first, with exit code 3. Its errors: no room\"]}"), codex.seen);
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
