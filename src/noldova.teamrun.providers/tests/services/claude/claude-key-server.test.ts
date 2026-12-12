/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer, request } from "node:http";
import { basename, dirname, join } from "node:path";
import { inspect } from "node:util";

import { ArgumentException } from "@noldova/context.exceptions";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ClaudeKeyCommand, ClaudeKeyServer } from "@noldova/teamrun.providers";

import { AddresslessServer } from "../../fixtures/addressless-server.fixture.js";
import { KeyCommandRun } from "../../fixtures/key-command-run.fixture.js";
import { NamedApiKeys } from "../../fixtures/named-api-keys.fixture.js";
import { RefusingServer } from "../../fixtures/refusing-server.fixture.js";
import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";

@TestClass
export class ClaudeKeyServerTests {
  private static readonly WINDOWS: string = "win32";
  private static readonly OWNER_ONLY: number = 0o600;
  private static readonly OWNER_ONLY_FOLDER: number = 0o700;
  private static readonly PERMISSION_BITS: number = 0o777;

  @TestMethod
  public async refusesABlankKeyAndStartsNoServerForIt(): Promise<void> {
    using folder = new TemporaryDirectory();
    const server = createServer();
    const keys = new ClaudeKeyServer(folder.path, server);

    const parameters: string[] = [];
    for (const key of ["", "  "])
      parameters.push(String((await Assert.throwsAsync(() => keys.issueAsync(key), ArgumentException)).parameterName));
    await keys.revokeAsync(null);

    Assert.areEqual(JSON.stringify(["key", "key"]), JSON.stringify(parameters));
    Assert.isFalse(server.listening);
    Assert.areEqual(0, readdirSync(folder.path).length);
  }

  @TestMethod
  public async letsEachGrantedProcessReadOnlyTheKeyItWasGrantedThroughTheHelperUntilItIsRevokedAndKeepsItOutOfAnInspection(): Promise<void> {
    using folder = new TemporaryDirectory();
    const keys = new ClaudeKeyServer(folder.path);
    const command = new ClaudeKeyCommand(process.platform);
    const first = await keys.issueAsync(NamedApiKeys.valueOf("k1"));
    const second = await keys.issueAsync(NamedApiKeys.valueOf("k2"));

    const read = [await KeyCommandRun.runAsync(command.commandOf(first)), await KeyCommandRun.runAsync(command.commandOf(second))];
    const tokenInFile = readFileSync(first.tokenFile, "utf8");
    const inspected = inspect(keys, { customInspect: false, showHidden: true, depth: 6 });
    const mode = statSync(first.tokenFile).mode & ClaudeKeyServerTests.PERMISSION_BITS;
    await keys.revokeAsync(first);
    const afterRevoke = [await KeyCommandRun.runAsync(command.commandOf(first)), await KeyCommandRun.runAsync(command.commandOf(second))];
    await keys.revokeAsync(second);

    Assert.areEqual(JSON.stringify([`0|${NamedApiKeys.valueOf("k1")}`, `0|${NamedApiKeys.valueOf("k2")}`]), JSON.stringify(read));
    Assert.areEqual(JSON.stringify(["1|", `0|${NamedApiKeys.valueOf("k2")}`]), JSON.stringify(afterRevoke));
    Assert.areEqual(first.token, tokenInFile);
    Assert.isFalse(inspected.includes(NamedApiKeys.valueOf("k1")) || inspected.includes(NamedApiKeys.valueOf("k2")));
    Assert.areNotEqual(first.token, second.token);
    Assert.areEqual(first.port, second.port);
    Assert.isTrue(process.platform === ClaudeKeyServerTests.WINDOWS || mode === ClaudeKeyServerTests.OWNER_ONLY);
    Assert.isFalse([command.commandOf(first), command.commandOf(second)].some(t => t.includes(first.token) || t.includes(second.token)));
    Assert.isFalse(existsSync(dirname(first.tokenFile)) || existsSync(dirname(second.tokenFile)));
  }

  @TestMethod
  public async makesItsMissingFolderOwnerOnlyAndKeepsEachGrantsTokenFolderInIt(): Promise<void> {
    using data = new TemporaryDirectory();
    const folder = data.resolve("keys", "claude");
    const keys = new ClaudeKeyServer(folder);

    const grant = await keys.issueAsync(NamedApiKeys.valueOf("k1"));
    const mode = statSync(folder).mode & ClaudeKeyServerTests.PERMISSION_BITS;
    const tokenFolder = dirname(grant.tokenFile);
    await keys.revokeAsync(grant);

    Assert.areEqual(folder, dirname(tokenFolder));
    Assert.isTrue(process.platform === ClaudeKeyServerTests.WINDOWS || mode === ClaudeKeyServerTests.OWNER_ONLY_FOLDER);
    Assert.areEqual(0, readdirSync(folder).length);
  }

  @TestMethod
  public async clearsTheTokenFoldersAnEndedRunLeftWhenItStartsAndKeepsAnythingElse(): Promise<void> {
    using data = new TemporaryDirectory();
    const left = data.resolve("teamrun-key-left");
    mkdirSync(left);
    writeFileSync(join(left, "token"), "old-token");
    writeFileSync(data.resolve("notes.txt"), "kept");
    const keys = new ClaudeKeyServer(data.path);

    const grant = await keys.issueAsync(NamedApiKeys.valueOf("k1"));
    const during = readdirSync(data.path).sort();
    const second = await keys.issueAsync(NamedApiKeys.valueOf("k2"));
    const both = readdirSync(data.path).length;
    await keys.revokeAsync(grant);
    await keys.revokeAsync(second);

    Assert.isFalse(existsSync(left));
    Assert.areEqual(JSON.stringify(["notes.txt", basename(dirname(grant.tokenFile))].sort()), JSON.stringify(during));
    Assert.areEqual(3, both);
    Assert.areEqual(JSON.stringify(["notes.txt"]), JSON.stringify(readdirSync(data.path)));
  }

  @TestMethod
  public async answersNotFoundToAnyOtherMethodHostOriginOrBearer(): Promise<void> {
    using folder = new TemporaryDirectory();
    const keys = new ClaudeKeyServer(folder.path);
    const grant = await keys.issueAsync(NamedApiKeys.valueOf("k1"));
    const bearer = `Bearer ${grant.token}`;
    const own = `127.0.0.1:${grant.port}`;

    const answers = [
      await ClaudeKeyServerTests.askAsync(grant.port, "GET", { Host: own, Authorization: bearer }),
      await ClaudeKeyServerTests.askAsync(grant.port, "POST", { Host: own, Authorization: bearer }),
      await ClaudeKeyServerTests.askAsync(grant.port, "GET", { Host: `localhost:${grant.port}`, Authorization: bearer }),
      await ClaudeKeyServerTests.askAsync(grant.port, "GET", { Host: own, Authorization: bearer, Origin: "https://example.com" }),
      await ClaudeKeyServerTests.askAsync(grant.port, "GET", { Host: own }),
      await ClaudeKeyServerTests.askAsync(grant.port, "GET", { Host: own, Authorization: "Bearer someone-else" })
    ];
    await keys.revokeAsync(grant);

    Assert.areEqual(JSON.stringify([`200|${NamedApiKeys.valueOf("k1")}`, "404|", "404|", "404|", "404|", "404|"]), JSON.stringify(answers));
  }

  @TestMethod
  public async failsTheGrantWhenItsServerCannotListenOrGetsNoPort(): Promise<void> {
    using folder = new TemporaryDirectory();
    const addressless = new AddresslessServer();
    const key = NamedApiKeys.valueOf("k1");

    const refused = await new ClaudeKeyServer(folder.path, new RefusingServer()).issueAsync(key)
      .then(() => "granted", (error: unknown) => error instanceof Error ? error.message : String(error));
    const portless = await new ClaudeKeyServer(folder.path, addressless).issueAsync(key)
      .then(() => "granted", (error: unknown) => error instanceof Error ? error.message : String(error));
    addressless.close();

    Assert.areEqual("The port is taken.", refused);
    Assert.areEqual("TeamRun's key server for Claude Code got no port.", portless);
    Assert.areEqual(0, readdirSync(folder.path).length);
  }

  private static askAsync(port: number, method: string, headers: Readonly<Record<string, string>>): Promise<string> {
    return new Promise<string>(resolve => {
      const asked = request({ host: "127.0.0.1", port, path: "/", method, headers, setHost: false, agent: false }, response => {
        let body = "";
        response.setEncoding("utf8");
        response.on("data", (chunk: string) => {
          body += chunk;
        });
        response.on("end", () => resolve(`${response.statusCode}|${body}`));
      });
      asked.on("error", () => resolve("dropped"));
      asked.end();
    });
  }
}
