/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Writable } from "node:stream";
import { afterEach, beforeEach, describe, it } from "node:test";

import { ProcessException } from "../../processes/process.exception.ts";
import { ProcessRunner } from "../../processes/process-runner.ts";
import { Git } from "../../repository/git.ts";
import { TakeDocsShots } from "../../take-docs-shots.ts";
import { DocsShotCheck } from "../docs-shot-check.ts";

const LINUX = ["chat.png", "chat-dark.png"];
const MAC = ["computer-use-card.png", "computer-use-card-dark.png"];

class TakingRunner extends ProcessRunner {
  public readonly runs: string[] = [];
  public failing: string = "none";
  public mostRuns: number = Number.MAX_SAFE_INTEGER;
  private readonly shots: string;
  private readonly names: readonly string[];
  private readonly contents: string[];

  public constructor(shots: string, names: readonly string[], ...contents: string[]) {
    super();
    this.shots = shots;
    this.names = names;
    this.contents = contents;
  }

  public override async runAsync(command: string, commandArguments: readonly string[]): Promise<number | null> {
    const run = [command, ...commandArguments].map(t => t === process.execPath ? "node" : t).join(" ");
    this.runs.push(run);
    if (run.includes(this.failing) || this.runs.length > this.mostRuns)
      return 3;
    if (run.includes("docs:shots:app")) {
      const content = this.contents.shift() ?? "";
      for (const name of this.names)
        await writeFile(path.join(this.shots, name), content);
    }
    return 0;
  }
}

describe("TakeDocsShots", () => {
  let root: string;
  let shots: string;
  let text: string;

  const takeAsync = async (runner: TakingRunner, platform: string, ...args: string[]): Promise<number> => {
    const output = new Writable({ write: (chunk, _encoding, done): void => { text += String(chunk); done(); } });
    return await new TakeDocsShots(root, runner, { npm_execpath: "npm-cli.js" }, platform, output).runAsync(args);
  };

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), "take-docs-shots-"));
    shots = path.join(root, DocsShotCheck.SCREENSHOTS);
    text = "";
    await mkdir(shots, { recursive: true });
    const old = new Date(2020, 0, 1);
    for (const name of [...LINUX, ...MAC]) {
      await writeFile(path.join(shots, name), "old");
      await utimes(path.join(shots, name), old, old);
    }
    const git = new Git(root, new ProcessRunner());
    await git.readOutputAsync(["init", "--quiet"]);
    await git.readOutputAsync(["add", "."]);
    await git.readOutputAsync(["-c", "user.name=Test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false", "commit", "--quiet", "-m", "Take"]);
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it("builds, takes the window's and the app's pictures on the screen they need, and compares them with the committed ones", async () => {
    const runner = new TakingRunner(shots, LINUX, "new");

    assert.equal(await takeAsync(runner, "linux"), 0);
    assert.deepEqual(runner.runs, ["build", "install:app", "build:app", "docs:shots:window", "docs:shots:app"]
      .map(t => `xvfb-run -a -s -screen 0 2560x2000x24 node npm-cli.js run ${t}`));
    assert.deepEqual(text.split("\n").slice(0, 3), ["2 pictures are taken on macOS, by the same command there.", "chat-dark.png", "chat.png"]);
    assert.match(text, /2 of 4 pictures differ\./u);
  });

  it("takes the computer use pictures alone on macOS, which needs no screen of its own", async () => {
    const runner = new TakingRunner(shots, MAC, "old");

    assert.equal(await takeAsync(runner, "darwin"), 0);
    assert.deepEqual(runner.runs.slice(3), ["node npm-cli.js run docs:shots:app -- computer-use.spec.ts"]);
    assert.match(text, /^2 pictures are taken on Linux, by the same command there\.\n0 of 4 pictures differ\./u);
  });

  it("names each picture the run did not take, and fails", async () => {
    assert.equal(await takeAsync(new TakingRunner(shots, ["chat.png"], "new"), "linux"), 1);
    assert.match(text, /^chat-dark\.png: this run did not take it\.\n/u);
    assert.equal(text.includes("pictures differ"), false);
  });

  it("takes all twice and accepts the same bytes only", async () => {
    const same = new TakingRunner(shots, LINUX, "new", "new");
    const other = new TakingRunner(shots, LINUX, "one", "two");

    assert.equal(await takeAsync(same, "linux", "--twice"), 0);
    assert.match(text, /0 of 4 pictures differ\.[^\n]*\nTwo runs gave the same pictures\. Compared with the last commit:\nchat-dark\.png\nchat\.png\n2 of 4/u);
    text = "";
    assert.equal(await takeAsync(other, "linux", "--twice"), 1);
    assert.match(text, /2 of 4 pictures differ\.[^\n]*\nTwo runs on one commit gave different pictures/u);
    assert.equal(await readFile(path.join(root, TakeDocsShots.FIRST_FOLDER, "chat.png"), "utf8"), "one");
    assert.deepEqual(same.runs.slice(5).map(t => t.split(" ").at(-1)), ["build", "docs:shots:window", "docs:shots:app"]);
  });

  it("stops at the step that fails, and names it", async () => {
    const unbuilt = new TakingRunner(shots, LINUX);
    unbuilt.failing = "install:app";
    const untaken = new TakingRunner(shots, LINUX);
    untaken.failing = "docs:shots:window";

    assert.deepEqual([await takeAsync(unbuilt, "linux"), await takeAsync(untaken, "linux")], [1, 1]);
    assert.deepEqual([unbuilt.runs.length, untaken.runs.length], [2, 4]);
    assert.equal(text, "npm run install:app failed, so the pictures are not complete.\nnpm run docs:shots:window failed, so the pictures are not complete.\n");
  });

  it("fails when the second run does, whose changed pictures make the first build stale", async () => {
    const runner = new TakingRunner(shots, LINUX, "new");
    runner.mostRuns = 7;

    assert.equal(await takeAsync(runner, "linux", "--twice"), 1);
    assert.match(text, /\nnpm run docs:shots:app failed, so the pictures are not complete\.\n$/u);
  });

  it("says how it is used, and needs npm", async () => {
    const runner = new TakingRunner(shots, LINUX);

    assert.deepEqual([await takeAsync(runner, "linux", "--thrice"), await takeAsync(runner, "linux", "--twice", "--twice")], [2, 2]);
    assert.equal(text, "Usage: npm run docs:shots [-- --twice]\n".repeat(2));
    await assert.rejects(new TakeDocsShots(root, runner, {}, "linux", new Writable()).runAsync([]), ProcessException);
    assert.deepEqual(runner.runs, []);
  });
});
