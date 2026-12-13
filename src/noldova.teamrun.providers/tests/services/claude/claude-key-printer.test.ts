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
import { ClaudeKeyPrinter, ClaudeKeyCommand } from "@noldova/teamrun.providers";

import { RecordingKeyPrinterHost } from "../../fixtures/recording-key-printer-host.fixture.js";
import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";

@TestClass
export class ClaudeKeyPrinterTests {
  private static readonly KEY: string = "placeholder-value-not-a-key";
  private static readonly TOKEN: string = "token-1";

  @TestMethod
  public async printsOnlyTheKeyTheServerGivesForTheTokenInTheFile(): Promise<void> {
    using folder = new TemporaryDirectory();
    const server = await ClaudeKeyPrinterTests.serveAsync(200, ClaudeKeyPrinterTests.KEY);
    const tokenFile = folder.resolve("token");
    writeFileSync(tokenFile, `${ClaudeKeyPrinterTests.TOKEN}\n`);
    const host = new RecordingKeyPrinterHost();

    await new ClaudeKeyPrinter(host).runAsync(true, [String(ClaudeKeyPrinterTests.portOf(server)), tokenFile]);
    server.close();

    Assert.areEqual(ClaudeKeyPrinterTests.KEY, host.chunks.join(""));
    Assert.areEqual(0, host.codes.length);
  }

  @TestMethod
  public async printsNothingAndExitsWithOneForWrongArgumentsAMissingTokenFileOrARefusedEmptyOrFailedAnswer(): Promise<void> {
    using folder = new TemporaryDirectory();
    const refusing = await ClaudeKeyPrinterTests.serveAsync(404, "");
    const empty = await ClaudeKeyPrinterTests.serveAsync(200, "");
    const closed = await ClaudeKeyPrinterTests.serveAsync(200, ClaudeKeyPrinterTests.KEY);
    const closedPort = ClaudeKeyPrinterTests.portOf(closed);
    await new Promise<void>(resolve => closed.close(() => resolve()));
    const tokenFile = folder.resolve("token");
    writeFileSync(tokenFile, ClaudeKeyPrinterTests.TOKEN);
    const cases: readonly (readonly string[])[] = [[], [String(ClaudeKeyPrinterTests.portOf(empty))],
      [String(ClaudeKeyPrinterTests.portOf(empty)), folder.resolve("missing")], [String(ClaudeKeyPrinterTests.portOf(refusing)), tokenFile],
      [String(ClaudeKeyPrinterTests.portOf(empty)), tokenFile], [String(closedPort), tokenFile]];
    const host = new RecordingKeyPrinterHost();

    for (const args of cases)
      await new ClaudeKeyPrinter(host).runAsync(true, args);
    refusing.close();
    empty.close();

    Assert.areEqual(JSON.stringify([1, 1, 1, 1, 1, 1]), JSON.stringify(host.codes));
    Assert.areEqual("", host.chunks.join(""));
  }

  @TestMethod
  public async findsItsScriptBesideItAndLoadingTheScriptDoesNothing(): Promise<void> {
    const command = new ClaudeKeyCommand(process.platform);
    const host = new RecordingKeyPrinterHost();

    await import(pathToFileURL(command.script).href);
    await new ClaudeKeyPrinter(host).runAsync(false, ["1", "token"]);

    Assert.areEqual(JSON.stringify([process.execPath, true]), JSON.stringify([command.program, command.script.endsWith("print-claude-key.js")]));
    Assert.areEqual("0|0", `${host.codes.length}|${host.chunks.length}`);
  }

  private static serveAsync(status: number, body: string): Promise<Server> {
    const server = createServer((request, response) => {
      response.writeHead(request.headers.authorization === `Bearer ${ClaudeKeyPrinterTests.TOKEN}` ? status : 401).end(body);
    });
    return new Promise<Server>(resolve => server.listen(0, "127.0.0.1", () => resolve(server)));
  }

  private static portOf(server: Server): number {
    const address = server.address();
    return Object.isNull(address) || Object.isString(address) ? 0 : address.port;
  }
}
