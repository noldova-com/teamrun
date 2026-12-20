/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { once } from "node:events";
import { access, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { Writable } from "node:stream";
import { afterEach, beforeEach, describe, it } from "node:test";
import { gunzipSync } from "node:zlib";

import { FolderMover } from "../../processes/folder-mover.ts";
import { ProcessRunner } from "../../processes/process-runner.ts";
import { Git } from "../../repository/git.ts";
import { UpdateDataCommand } from "../../update-data.ts";
import { UpdateDataCheck } from "../update-data-check.ts";

class HookedMover extends FolderMover {
  public readonly refused: Set<string> = new Set();
  public afterHold: (() => Promise<void>) | null = null;

  public override async moveAsync(from: string, to: string): Promise<void> {
    if (this.refused.has(path.basename(from)))
      throw new Error(`The disk refuses ${path.basename(from)}.`);
    await super.moveAsync(from, to);
    const hook = path.basename(to) === "old" ? this.afterHold : null;
    this.afterHold = null;
    await hook?.();
  }
}

describe("UpdateDataCommand", () => {
  const tests = "src/noldova.teamrun.runtime/tests";
  let root: string;
  let release: string;
  let text: string;
  let command: UpdateDataCommand;
  let mover: HookedMover;
  let server: Server;
  let records: Map<string, string>;

  const writeAsync = async (folder: string, files: Readonly<Record<string, string>>): Promise<void> => {
    for (const [file, content] of Object.entries(files)) {
      await mkdir(path.dirname(path.join(folder, file)), { recursive: true });
      await writeFile(path.join(folder, file), content);
    }
  };

  const commitAsync = async (files: Readonly<Record<string, string>>): Promise<string> => {
    const git = new Git(release, new ProcessRunner());
    await writeAsync(release, files);
    await git.readOutputAsync(["init", "--quiet"]);
    await git.readOutputAsync(["add", "."]);
    const author = ["-c", "user.name=Test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false"];
    await git.readOutputAsync([...author, "commit", "--quiet", "-m", "Release"]);
    return (await git.readOutputAsync(["rev-parse", "HEAD"])).trim();
  };

  const releaseOf = (database: string): Readonly<Record<string, string>> => ({
    "version.json": "{ \"version\": \"0.0.6\" }\n",
    "scripts/installs/root-install.ts": "import { writeFileSync } from \"node:fs\";\nwriteFileSync(\"installed\", \"\");\n",
    "scripts/build.ts": "import { renameSync } from \"node:fs\";\nrenameSync(\"installed\", \"built\");\n",
    "scripts/test.ts": [
      "import { mkdirSync, readFileSync, writeFileSync } from \"node:fs\";",
      "const data = String(process.env[\"TEAMRUN_UPDATE_DATA\"]);",
      "readFileSync(\"built\");",
      "mkdirSync(`${data}/modules/teamrun/chats/one/.git`, { recursive: true });",
      "writeFileSync(`${data}/modules/teamrun/chats/one/.git/HEAD`, \"\");",
      `const maker = readFileSync("${tests}/fixtures/updates/maker.txt", "utf8");`,
      database,
      "writeFileSync(`${data}/contents.json`, JSON.stringify({ root: data, step: process.argv.slice(2).join(\" \") }));",
      ""
    ].join("\n")
  });
  const made = "writeFileSync(`${data}/modules/teamrun/teamrun.sqlite`, `SQLite format 3\\0${maker}`);";

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), "update-data-"));
    release = await mkdtemp(path.join(tmpdir(), "update-data-release-"));
    text = "";
    records = new Map();
    mover = new HookedMover();
    server = createServer((request, response) => {
      const body = records.get(String(request.url).replace("/teamrun-", ""));
      response.statusCode = Object.isUndefined(body) ? 404 : 200;
      response.end(JSON.stringify({ body }));
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    assert.ok(Object.isObject(address) && !Object.isNull(address));
    const output = new Writable({ write: (chunk, _encoding, done): void => { text += String(chunk); done(); } });
    command = new UpdateDataCommand(root, output, new ProcessRunner(), release, `http://127.0.0.1:${address.port}/teamrun-`, mover);
    await writeAsync(root, { [`${tests}/fixtures/updates/maker.txt`]: "made by the sample", [`${tests}/services/update-data-maker.test.ts`]: "" });
  });

  afterEach(async () => {
    server.close();
    await rm(root, { recursive: true, force: true });
    await rm(release, { recursive: true, force: true });
  });

  it("builds the commit the release record names with the maker in it and packs what it saved under the published version, without a Git folder", async () => {
    const commit = await commitAsync(releaseOf(made));
    records.set("0.0.7", `TeamRun 0.0.7.\r\n\r\nBuilt from noldova-com/teamrun at ${commit}.\r\n`);
    await writeAsync(root, { [`${UpdateDataCheck.FOLDER}/0.0.7/old.txt`]: "" });

    assert.equal(await command.runAsync(["0.0.7"]), 0);
    const folder = path.join(root, UpdateDataCheck.FOLDER, "0.0.7");
    assert.equal(text, `The data TeamRun 0.0.7 saved, built from ${commit}, is in ${path.relative(root, folder)}.\n`);
    assert.match(await readFile(path.join(folder, "contents.json"), "utf8"), /"step":"--filter UpdateDataMakerTests"/u);
    assert.equal(gunzipSync(await readFile(path.join(folder, UpdateDataCheck.DATABASE_FILE))).toString("utf8"), "SQLite format 3\0made by the sample");
    assert.equal(await readFile(path.join(folder, UpdateDataCommand.RELEASE_FILE), "utf8"),
      `{\n  "version": "0.0.7",\n  "commit": "${commit}"\n}\n`);
    for (const gone of ["old.txt", "modules/teamrun/teamrun.sqlite", "modules/teamrun/chats/one/.git"])
      await assert.rejects(access(path.join(folder, gone)));
    for (const other of [path.join(UpdateDataCheck.FOLDER, "0.0.6"), "_build/update-data/0.0.7"])
      await assert.rejects(access(path.join(root, other)));
  });

  it("takes the recorded commit, not a later one that names the same version", async () => {
    const commit = await commitAsync(releaseOf(made));
    await commitAsync(releaseOf("throw new Error(\"the unreleased commit ran\");"));
    records.set("0.0.6", `Built from noldova-com/teamrun at ${commit}.`);

    assert.equal(await command.runAsync(["0.0.6"]), 0);
    assert.ok((await readFile(path.join(root, UpdateDataCheck.FOLDER, "0.0.6", UpdateDataCommand.RELEASE_FILE), "utf8")).includes(commit));
  });

  it("runs nothing without a release record that names exactly one commit", async () => {
    const built = `Built from noldova-com/teamrun at ${"a".repeat(40)}.`;
    records.set("0.0.8", "TeamRun 0.0.8.");
    records.set("0.0.9", `${built}\n${built}`);

    await assert.rejects(command.runAsync(["0.0.7"]), /answered 404, so TeamRun 0\.0\.7 has no release record/u);
    for (const version of ["0.0.8", "0.0.9"])
      await assert.rejects(command.runAsync([version]), /doesn't name exactly one commit it was built from/u);
  });

  it("keeps the folder as it was when a step of the release fails, or the maker left no database or another file in its place", async () => {
    const other = "writeFileSync(`${data}/modules/teamrun/teamrun.sqlite`, maker);";
    const cases = new Map([
      ["process.exitCode = 3;", /"scripts\/test\.ts --filter UpdateDataMakerTests" of the release ended with exit code 3\./u],
      ["", /ENOENT/u],
      [other, /left no SQLite database/u]
    ]);
    await writeAsync(root, { [`${UpdateDataCheck.FOLDER}/0.0.7/old.txt`]: "" });
    for (const [database, expected] of cases) {
      records.set("0.0.7", `Built from noldova-com/teamrun at ${await commitAsync(releaseOf(database))}.`);

      await assert.rejects(command.runAsync(["0.0.7"]), expected);
      assert.deepEqual(await readdir(path.join(root, UpdateDataCheck.FOLDER, "0.0.7")), ["old.txt"]);
      await assert.rejects(access(path.join(root, "_build/update-data/0.0.7")));
    }
  });

  it("lets no second run touch a version another is replacing, while other versions go on", async () => {
    const versionOf = async (version: string): Promise<unknown> =>
      JSON.parse(await readFile(path.join(root, UpdateDataCheck.FOLDER, version, UpdateDataCommand.RELEASE_FILE), "utf8"));
    const commit = await commitAsync(releaseOf(made));
    for (const version of ["0.0.7", "0.0.8"]) {
      records.set(version, `Built from noldova-com/teamrun at ${commit}.`);
      await writeAsync(root, { [`${UpdateDataCheck.FOLDER}/${version}/old.txt`]: version });
    }
    let others = 0;
    mover.afterHold = async (): Promise<void> => {
      await assert.rejects(command.runAsync(["0.0.7"]), /another run is making .*0\.0\.7, or one was stopped midway/u);
      assert.equal(await readFile(path.join(root, "_build/update-data/0.0.7/old/old.txt"), "utf8"), "0.0.7");
      others += await command.runAsync(["0.0.8"]) + 1;
    };

    assert.equal(await command.runAsync(["0.0.7"]), 0);
    assert.equal(others, 1);
    for (const version of ["0.0.7", "0.0.8"]) {
      assert.deepEqual(await versionOf(version), { version, commit });
      await assert.rejects(access(path.join(root, UpdateDataCheck.FOLDER, version, "old.txt")));
      await assert.rejects(access(path.join(root, "_build/update-data", version)));
    }
  });

  it("puts the old data back when the new can't take its place, and says where it is when that fails too", async () => {
    const folder = path.join(root, UpdateDataCheck.FOLDER, "0.0.7");
    const held = path.join(root, "_build/update-data/0.0.7/old");
    records.set("0.0.7", `Built from noldova-com/teamrun at ${await commitAsync(releaseOf(made))}.`);
    await writeAsync(folder, { "old.txt": "saved before" });
    mover.refused.add("new");

    await assert.rejects(command.runAsync(["0.0.7"]), /^Error: The disk refuses new\.$/u);
    assert.equal(await readFile(path.join(folder, "old.txt"), "utf8"), "saved before");
    await assert.rejects(access(path.dirname(held)));

    mover.refused.add("old");
    await assert.rejects(command.runAsync(["0.0.7"]), (error: Error) => error.message.endsWith(`What it held is in ${held}.`));
    await assert.rejects(access(folder));
    assert.equal(await readFile(path.join(held, "old.txt"), "utf8"), "saved before");
    mover.refused.clear();
    await assert.rejects(command.runAsync(["0.0.7"]), /or one was stopped midway/u);
    assert.equal(await readFile(path.join(held, "old.txt"), "utf8"), "saved before");
  });

  it("says how it is used without one version", async () => {
    for (const args of [[], ["a".repeat(40)], ["0.0.7", "more"]])
      assert.equal(await command.runAsync(args), 2);
    assert.equal(text, "Usage: npm run update-data -- <released version>\n".repeat(3));
  });
});
