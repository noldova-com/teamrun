/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawn } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

@TestClass
export class FakeAcpAgentTests {
  @TestMethod
  public async startsWithoutLoadingTeamRunsPackages(): Promise<void> {
    const hook = `import { registerHooks } from "node:module";
      console.error("watched");
      registerHooks({ resolve(name, context, next) { if (name.startsWith("@noldova/teamrun")) console.error(name); return next(name, context); } });`;
    const agent = spawn(process.execPath, [`--import=data:text/javascript,${encodeURIComponent(hook)}`, fileURLToPath(new URL("./fake-acp-agent.fixture.js", import.meta.url))],
      { windowsHide: true, stdio: ["ignore", "ignore", "pipe"] });
    let errors = "";
    agent.stderr.setEncoding("utf8").on("data", (text: string) => errors += text);

    const [code] = await once(agent, "close");

    Assert.areEqual(JSON.stringify([0, "watched\n"]), JSON.stringify([code, errors]));
  }
}
