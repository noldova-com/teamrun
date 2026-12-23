/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { once } from "node:events";
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { Writable } from "node:stream";
import { afterEach, beforeEach, describe, it } from "node:test";

import { OutsidePackagesCommand } from "../../outside-packages.ts";
import { NewestVersionsReader } from "../newest-versions.reader.ts";
import { OutsidePackage } from "../outside-package.ts";
import { OutsidePinsReader } from "../outside-pins.reader.ts";

describe("OutsidePackagesCommand", () => {
  let root: string;
  let text: string;
  let server: Server;
  let answers: Map<string, string>;
  let command: OutsidePackagesCommand;

  const writeAsync = async (file: string, content: string): Promise<void> => {
    await mkdir(path.dirname(path.join(root, file)), { recursive: true });
    await writeFile(path.join(root, file), content);
  };

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), "teamrun-outside-packages-"));
    await writeAsync("package.json", JSON.stringify({ dependencies: { "@noldova/context.core": "0.0.1", parse5: "8.1.1" }, devDependencies: { "@types/node": "26.6.6" } }));
    await writeAsync("src/package.json", JSON.stringify({ devDependencies: { typescript: "6.0.3" } }));
    await writeAsync("src/one/package.json", JSON.stringify({ name: "one", optionalDependencies: { rxjs: "7.8.2" } }));
    await writeAsync("src/two/readme.md", "No manifest.");
    await writeAsync("app/package.json", JSON.stringify({ devDependencies: { electron: "44.9.1" } }));
    await writeAsync("app/src/window/package.json", JSON.stringify({ dependencies: { "@noldova/desktop.window": "0.0.1" } }));
    await writeAsync(OutsidePinsReader.RESOURCES, "  public static readonly grokVersion: string = \"1.0.70\";\n  public static readonly cursorVersion: string = \"2026.10.22-27dcf5f\";\n");
    answers = new Map([
      ["/parse5/latest", "{\"version\":\"8.1.1\"}"],
      ["/@types/node/latest", "{\"version\":\"26.6.12\"}"],
      ["/typescript/latest", "{\"version\":\"7.1.2\"}"],
      ["/rxjs/latest", "{\"version\":\"7.8.2\"}"],
      ["/electron/latest", "{\"version\":\"44.9.1\"}"],
      ["/grok", "1.0.116\n"],
      ["/cursor", "curl https://downloads.cursor.com/lab/2026.10.22-27dcf5f/linux/x64/agent-cli-package.tar.gz"]
    ]);
    server = createServer((request, response) => {
      const answer = answers.get(request.url ?? "");
      response.statusCode = Object.isUndefined(answer) ? 404 : 200;
      response.end(answer);
    });
    server.listen(0, "localhost");
    await once(server, "listening");
    const bound = server.address();
    assert.ok(Object.isObject(bound));
    const address = `http://localhost:${bound.port}/`;
    text = "";
    const output = new Writable({
      write: (chunk, _encoding, callback): void => {
        text += String(chunk);
        callback();
      }
    });
    command = new OutsidePackagesCommand(output, new OutsidePinsReader(root), new NewestVersionsReader(address, `${address}grok`, `${address}cursor`));
  });

  afterEach(async () => {
    server.close();
    await once(server, "close");
    await rm(root, { recursive: true, force: true });
  });

  it("lists what is behind as code, so no name notifies anyone, and apart from it what another package holds back", async () => {
    const file = path.join(root, "list.md");
    const expected = "| Package | Ours | Newest |\n|---|---|---|\n| `@types/node` | 26.6.6 | 26.6.12 |\n| `Grok` | 1.0.70 | 1.0.116 |\n"
      + "\nHeld back:\n\n| Package | Ours | Newest | Why it waits |\n|---|---|---|---|\n| `typescript` | 6.0.3 | 7.1.2 | Angular's compiler allows no newer one |\n";

    assert.equal(await command.runAsync([file]), 0);

    assert.equal(text, expected);
    assert.equal(await readFile(file, "utf8"), expected);
  });

  it("writes no list when only held packages are behind", async () => {
    const file = path.join(root, "list.md");
    answers.set("/@types/node/latest", "{\"version\":\"26.6.6\"}");
    answers.set("/grok", "1.0.70\n");

    assert.equal(await command.runAsync([file]), 0);

    assert.match(text, /^No outside package is behind\.\n\nHeld back:\n/u);
    await assert.rejects(access(file));
  });

  it("fails when a source answers with an error or names no version", async () => {
    answers.delete("/rxjs/latest");
    await assert.rejects(command.runAsync([]), /rxjs\/latest answered 404\.$/u);
    answers.set("/rxjs/latest", "{\"version\":\"| x |\"}");
    await assert.rejects(command.runAsync([]), /rxjs\/latest names no version\.$/u);
    answers.set("/rxjs/latest", "{\"version\":\"7.8.2\"}");
    answers.set("/grok", "<html>");
    await assert.rejects(command.runAsync([]), /grok names no version\.$/u);
  });

  it("fails when the providers' resources name no version of a program", async () => {
    await writeAsync(OutsidePinsReader.RESOURCES, "  public static readonly grokVersion: string = \"1.0.70\";\n");

    await assert.rejects(command.runAsync([]), /names no version of Cursor\.$/u);
  });

  it("answers more than one argument with its usage", async () => {
    assert.equal(await command.runAsync(["one", "two"]), 2);
    assert.match(text, /^Usage: npm run outside-packages/u);
  });

  it("compares versions by their numbers, dated ones included", () => {
    const isBehind = (pinned: string, newest: string): boolean => new OutsidePackage("one", pinned, newest, null).isBehind;

    assert.deepEqual([
      isBehind("1.9.0", "1.10.0"), isBehind("1.10.0", "1.9.0"), isBehind("2.0.0", "1.9.9"), isBehind("1.2.3", "1.2.3"),
      isBehind("2026.10.22-27dcf5f", "2026.12.15-99da7c2"), isBehind("2026.10.22-27dcf5f", "2026.10.22-99da7c2")
    ], [true, false, false, false, true, false]);
  });
});
