/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { pathToFileURL } from "node:url";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ClaudeKeyHelper, ClaudeKeyHelperCommand } from "@noldova/teamrun.providers";

import { RecordingKeyHelperHost } from "../../fixtures/recording-key-helper-host.fixture.js";
import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";

@TestClass
export class ClaudeKeyHelperTests {
  private static readonly KEY: string = "placeholder-value-not-a-key";
  private static readonly TOKEN: string = "token-1";

  @TestMethod
  public async printsOnlyTheKeyTheServerGivesForTheTokenInTheFile(): Promise<void> {
    using folder = new TemporaryDirectory();
    const server = await ClaudeKeyHelperTests.serveAsync(200, ClaudeKeyHelperTests.KEY);
    const tokenFile = folder.resolve("token");
    writeFileSync(tokenFile, `${ClaudeKeyHelperTests.TOKEN}\n`);
    const host = new RecordingKeyHelperHost();

    await new ClaudeKeyHelper(host).runAsync(true, [String(ClaudeKeyHelperTests.portOf(server)), tokenFile]);
    server.close();

    Assert.areEqual(ClaudeKeyHelperTests.KEY, host.chunks.join(""));
    Assert.areEqual(0, host.codes.length);
  }

  @TestMethod
  public async printsNothingAndExitsWithOneForWrongArgumentsAMissingTokenFileOrARefusedEmptyOrFailedAnswer(): Promise<void> {
    using folder = new TemporaryDirectory();
    const refusing = await ClaudeKeyHelperTests.serveAsync(404, "");
    const empty = await ClaudeKeyHelperTests.serveAsync(200, "");
    const closed = await ClaudeKeyHelperTests.serveAsync(200, ClaudeKeyHelperTests.KEY);
    const closedPort = ClaudeKeyHelperTests.portOf(closed);
    await new Promise<void>(resolve => closed.close(() => resolve()));
    const tokenFile = folder.resolve("token");
    writeFileSync(tokenFile, ClaudeKeyHelperTests.TOKEN);
    const cases: readonly (readonly string[])[] = [[], [String(ClaudeKeyHelperTests.portOf(empty))],
      [String(ClaudeKeyHelperTests.portOf(empty)), folder.resolve("missing")], [String(ClaudeKeyHelperTests.portOf(refusing)), tokenFile],
      [String(ClaudeKeyHelperTests.portOf(empty)), tokenFile], [String(closedPort), tokenFile]];
    const host = new RecordingKeyHelperHost();

    for (const args of cases)
      await new ClaudeKeyHelper(host).runAsync(true, args);
    refusing.close();
    empty.close();

    Assert.areEqual(JSON.stringify([1, 1, 1, 1, 1, 1]), JSON.stringify(host.codes));
    Assert.areEqual("", host.chunks.join(""));
  }

  @TestMethod
  public async findsItsScriptBesideItAndLoadingTheScriptDoesNothing(): Promise<void> {
    const command = new ClaudeKeyHelperCommand(process.platform);
    const host = new RecordingKeyHelperHost();

    await import(pathToFileURL(command.script).href);
    await new ClaudeKeyHelper(host).runAsync(false, ["1", "token"]);

    Assert.areEqual(JSON.stringify([process.execPath, true]), JSON.stringify([command.program, command.script.endsWith("print-claude-key.js")]));
    Assert.areEqual("0|0", `${host.codes.length}|${host.chunks.length}`);
  }

  private static serveAsync(status: number, body: string): Promise<Server> {
    const server = createServer((request, response) => {
      response.writeHead(request.headers.authorization === `Bearer ${ClaudeKeyHelperTests.TOKEN}` ? status : 401).end(body);
    });
    return new Promise<Server>(resolve => server.listen(0, "127.0.0.1", () => resolve(server)));
  }

  private static portOf(server: Server): number {
    const address = server.address();
    return Object.isNull(address) || Object.isString(address) ? 0 : address.port;
  }
}
