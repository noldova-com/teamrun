/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Writable } from "node:stream";
import { afterEach, describe, it } from "node:test";

import "@noldova/context.core";

import { EndToEndTest } from "../../end-to-end-test.ts";
import { ProcessRunner } from "../../processes/process-runner.ts";
import { EndToEndSpecs } from "../end-to-end-specs.ts";
import { SpecPart } from "../spec-part.ts";

const folders: string[] = [];
const SECONDS = { "a.spec.ts": 50, "b.spec.ts": 30, "c.spec.ts": 20, "docs-shots/d.spec.ts": 40, "gone.spec.ts": 900 };
const TIMES = Object.fromEntries(Object.entries(SECONDS).map(([file, seconds]) => [file, { [process.platform]: seconds, other: 100 - seconds }]));

class RecordingRunner extends ProcessRunner {
  public readonly runs: string[] = [];
  public readonly specs: (string | undefined)[] = [];
  private readonly exitCodes: (number | null)[];

  public constructor(...exitCodes: (number | null)[]) {
    super();
    this.exitCodes = exitCodes;
  }

  public override async runAsync(_command: string, commandArguments: readonly string[], _directory: string, environment?: NodeJS.ProcessEnv): Promise<number | null> {
    this.runs.push(commandArguments.join(" "));
    this.specs.push(environment?.["TEAMRUN_E2E_SPECS"]);
    return await Promise.resolve(this.exitCodes[this.runs.length - 1] ?? null);
  }
}

const rootWith = (specs: readonly string[]): string => {
  const root = mkdtempSync(path.join(tmpdir(), "end-to-end-"));
  folders.push(root);
  const folder = path.join(root, "src", "noldova.teamrun", "tests", "e2e");
  mkdirSync(path.join(folder, "docs-shots"), { recursive: true });
  for (const spec of specs)
    writeFileSync(path.join(folder, spec), "");
  writeFileSync(path.join(folder, EndToEndSpecs.TIMES_FILE), JSON.stringify(TIMES));
  return root;
};

const runIn = async (root: string, runner: RecordingRunner, args: readonly string[], event: string = "push"): Promise<{ exitCode: number; text: string }> => {
  let text = "";
  const output = new Writable({ write: (chunk, _encoding, done): void => { text += String(chunk); done(); } });
  const exitCode = await new EndToEndTest(root, runner, { GITHUB_EVENT_NAME: event }, output).runAsync(args);
  return { exitCode, text };
};

describe("EndToEndTest", () => {
  const all = ["a.spec.ts", "b.spec.ts", "c.spec.ts", "docs-shots/d.spec.ts"];

  afterEach(() => {
    for (const folder of folders.splice(0))
      rmSync(folder, { recursive: true, force: true });
  });

  it("checks the specs' types, then runs each part's specs, balanced by their recorded times", async () => {
    const root = rootWith(all);
    const runner = new RecordingRunner(0, 0, 0, 0);

    const first = await runIn(root, runner, ["--shard=1/2"]);
    const second = await runIn(root, runner, ["--shard=2/2", "--repeat-each=2"]);

    assert.deepEqual([first.exitCode, second.exitCode], [0, 0]);
    assert.deepEqual(runner.specs, [undefined, "a.spec.ts,c.spec.ts", undefined, "b.spec.ts,docs-shots/d.spec.ts"]);
    assert.match(runner.runs[0] ?? "", /tsc -p src\/noldova\.teamrun\/tests\/e2e$/);
    assert.match(runner.runs[3] ?? "", /playwright\.config\.ts --repeat-each=2$/);
    assert.equal(first.text, "Running part 1/2 of the end-to-end test: 2 spec files, about 70 s by spec-times.json.\n");
  });

  it("leaves the docs shots' specs out of the balance on a pull request, whose configuration doesn't run them", async () => {
    const runner = new RecordingRunner(0, 0);

    await runIn(rootWith(all), runner, ["--shard=2/2"], "pull_request");

    assert.equal(runner.specs[1], "b.spec.ts,c.spec.ts");
  });

  it("counts a spec with no recorded time as an average one and names it", async () => {
    const runner = new RecordingRunner(0, 0);

    const { text } = await runIn(rootWith([...all, "new.spec.ts"]), runner, ["--shard=1/2"]);

    assert.equal(runner.specs[1], "a.spec.ts,b.spec.ts");
    assert.match(text, /spec-times\.json has no time for new\.spec\.ts, so each counts as an average spec file\./);
  });

  it("runs every spec without a part, passes filters on, and stops at a failed type check or a wrong part", async () => {
    const root = rootWith(all);
    const whole = new RecordingRunner(0, 3);
    const unchecked = new RecordingRunner(2);
    const killed = new RecordingRunner(null);
    const refused = new RecordingRunner();

    const results = [await runIn(root, whole, ["a.spec.ts:4"]), await runIn(root, unchecked, []), await runIn(root, killed, []), await runIn(root, refused, ["--shard=5/4"]),
      await runIn(root, refused, ["--shard=1/2", "--shard=2/2"])];

    assert.deepEqual(results.map(t => t.exitCode), [3, 2, 1, 2, 2]);
    assert.deepEqual([whole.specs[1], whole.runs[1]?.endsWith(" a.spec.ts:4"), unchecked.runs.length, refused.runs.length], [undefined, true, 1, 0]);
    assert.match(results[3]?.text ?? "", /--shard takes a part and the parts, such as 2\/4, with 2 to 8 parts\./);
  });

  it("balances by the times of the system it runs on", async () => {
    const folder = path.join(rootWith(all), "src", "noldova.teamrun", "tests", "e2e");
    const part = SpecPart.parse("1/2");
    assert.ok(!Object.isNull(part));

    const own = await new EndToEndSpecs(folder, process.platform, false).selectAsync(part);
    const other = await new EndToEndSpecs(folder, "other", false).selectAsync(part);

    assert.deepEqual([own.files, own.seconds], [["a.spec.ts", "c.spec.ts"], 70]);
    assert.deepEqual([other.files, other.seconds], [["a.spec.ts", "c.spec.ts"], 130]);
  });

  it("gives every end-to-end spec of this repository to exactly one part", async () => {
    const specs = new EndToEndSpecs(path.resolve(import.meta.dirname, "..", "..", "..", "src", "noldova.teamrun", "tests", "e2e"), "win32", false);
    const selected: string[][] = [];
    for (const count of [1, 2, 3, 4, 6]) {
      const files: string[] = [];
      for (let part = 1; part <= count; part++) {
        const parsed = SpecPart.parse(`${part}/${count}`);
        if (!Object.isNull(parsed))
          files.push(...(await specs.selectAsync(parsed)).files);
      }
      selected.push(files.sort());
    }
    const [none, ...whole] = selected;

    assert.deepEqual(none, []);
    assert.ok((whole[0]?.length ?? 0) > 0);
    for (const files of whole) {
      assert.equal(new Set(files).size, files.length);
      assert.deepEqual(files, whole[0]);
    }
  });
});
