/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Writable } from "node:stream";
import { afterEach, beforeEach, describe, it } from "node:test";
import { gunzipSync } from "node:zlib";

import { ProcessRunner } from "../../processes/process-runner.ts";
import { Git } from "../../repository/git.ts";
import { UpdateDataCommand } from "../../update-data.ts";
import { UpdateDataCheck } from "../update-data-check.ts";

describe("UpdateDataCommand", () => {
  const tests = "src/noldova.teamrun.runtime/tests";
  let root: string;
  let release: string;
  let text: string;
  let command: UpdateDataCommand;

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

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), "update-data-"));
    release = await mkdtemp(path.join(tmpdir(), "update-data-release-"));
    text = "";
    const output = new Writable({ write: (chunk, _encoding, done): void => { text += String(chunk); done(); } });
    command = new UpdateDataCommand(root, output, new ProcessRunner(), release);
    await writeAsync(root, { [`${tests}/fixtures/updates/maker.txt`]: "made by the sample", [`${tests}/services/update-data-maker.test.ts`]: "" });
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
    await rm(release, { recursive: true, force: true });
  });

  it("builds the release with the maker in it and packs what it saved, without a Git folder", async () => {
    const commit = await commitAsync({
      "version.json": "{ \"version\": \"0.0.7\" }\n",
      "scripts/installs/root-install.ts": "import { writeFileSync } from \"node:fs\";\nwriteFileSync(\"installed\", \"\");\n",
      "scripts/build.ts": "import { renameSync } from \"node:fs\";\nrenameSync(\"installed\", \"built\");\n",
      "scripts/test.ts": [
        "import { mkdirSync, readFileSync, writeFileSync } from \"node:fs\";",
        "const data = String(process.env[\"TEAMRUN_UPDATE_DATA\"]);",
        "readFileSync(\"built\");",
        "mkdirSync(`${data}/modules/teamrun/chats/one/.git`, { recursive: true });",
        "writeFileSync(`${data}/modules/teamrun/chats/one/.git/HEAD`, \"\");",
        `writeFileSync(\`\${data}/modules/teamrun/teamrun.sqlite\`, readFileSync("${tests}/fixtures/updates/maker.txt"));`,
        "writeFileSync(`${data}/contents.json`, process.argv.slice(2).join(\" \"));",
        ""
      ].join("\n")
    });
    await writeAsync(root, { [`${UpdateDataCheck.FOLDER}/0.0.7/old.txt`]: "" });

    assert.equal(await command.runAsync([commit]), 0);
    const folder = path.join(root, UpdateDataCheck.FOLDER, "0.0.7");
    assert.equal(text, `The data TeamRun 0.0.7 saved is in ${path.relative(root, folder)}.\n`);
    assert.equal(await readFile(path.join(folder, "contents.json"), "utf8"), "--filter UpdateDataMakerTests");
    assert.equal(gunzipSync(await readFile(path.join(folder, "modules/teamrun/teamrun.sqlite.gz"))).toString("utf8"), "made by the sample");
    for (const gone of ["old.txt", "modules/teamrun/teamrun.sqlite", "modules/teamrun/chats/one/.git"])
      await assert.rejects(access(path.join(folder, gone)));
  });

  it("stops at a step of the release that fails and keeps the folder as it was", async () => {
    const commit = await commitAsync({
      "version.json": "{ \"version\": \"0.0.7\" }\n",
      "scripts/installs/root-install.ts": "",
      "scripts/build.ts": "process.exitCode = 3;\n"
    });
    await writeAsync(root, { [`${UpdateDataCheck.FOLDER}/0.0.7/old.txt`]: "" });

    await assert.rejects(command.runAsync([commit]), /"scripts\/build\.ts" of the release ended with exit code 3\./u);
    await access(path.join(root, UpdateDataCheck.FOLDER, "0.0.7", "old.txt"));
  });

  it("refuses a commit that names no version", async () => {
    const commit = await commitAsync({ "version.json": "{}\n" });

    await assert.rejects(command.runAsync([commit]), /names no version/u);
  });

  it("says how it is used without one full commit", async () => {
    for (const args of [[], ["0.0.7"], ["a".repeat(40), "more"]])
      assert.equal(await command.runAsync(args), 2);
    assert.equal(text, "Usage: npm run update-data -- <released commit>\n".repeat(3));
  });
});
