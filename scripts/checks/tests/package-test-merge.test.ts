/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Writable } from "node:stream";
import { afterEach, describe, it } from "node:test";

import "@noldova/context.core";

import { BuildLayout } from "../../packages/build-layout.ts";
import { PackageCatalog } from "../../packages/package-catalog.ts";
import { SpecPart } from "../../parts/spec-part.ts";
import { ProcessRunner } from "../../processes/process-runner.ts";
import { CheckedOutCode } from "../../repository/checked-out-code.ts";
import { Git } from "../../repository/git.ts";
import { PackageCoverageScope } from "../package-coverage-scope.ts";
import { PackageTestMerge } from "../package-test-merge.ts";
import { PackageTestPart } from "../package-test-part.ts";

class PartedRoot {
  public static readonly TESTS: readonly string[] = ["sample › Tests.first", "sample › Tests.second", "sample › Tests.third"];

  private static readonly SAMPLE: string = [
    "export const choose = value => {",
    "  if (value > 1)",
    "    return \"large\";",
    "  return \"small\";",
    "};",
    ""
  ].join("\n");

  public readonly root: string = realpathSync(mkdtempSync(path.join(tmpdir(), "package-test-merge-")));
  public readonly parts: string = path.join(this.root, "parts");
  private readonly runner: ProcessRunner = new ProcessRunner();
  private readonly production: string = path.join(this.root, "node_modules", "@noldova", "teamrun.sample");

  public constructor() {
    mkdirSync(path.join(this.root, "src", "noldova.teamrun.sample", "src"), { recursive: true });
    this.writeManifest({});
    this.writeTest("tracked.test.ts", "assert.equal(choose(2), \"large\");\n");
    mkdirSync(this.production, { recursive: true });
    writeFileSync(path.join(this.production, "package.json"), JSON.stringify({ type: "module" }));
    this.writeSample(PartedRoot.SAMPLE);
    mkdirSync(this.parts);
  }

  public async commitAsync(): Promise<void> {
    const git = new Git(this.root, this.runner);
    await git.readOutputAsync(["init", "--quiet"]);
    await git.readOutputAsync(["add", "src"]);
    await git.readOutputAsync(["-c", "user.name=Test", "-c", "user.email=user-1@host-1.example", "-c", "commit.gpgsign=false", "commit", "--quiet", "--allow-empty", "-m", "Sample"]);
  }

  public writeManifest(noldova: Readonly<Record<string, unknown>>): void {
    writeFileSync(path.join(this.root, "src", "noldova.teamrun.sample", "package.json"), JSON.stringify({ name: "@noldova/teamrun.sample", version: "__VERSION__", private: true, noldova }));
  }

  public writeTest(name: string, text: string): void {
    writeFileSync(path.join(this.root, "src", "noldova.teamrun.sample", "src", name), text);
  }

  public writeSample(text: string): void {
    writeFileSync(path.join(this.production, "sample.js"), text);
  }

  public async keepAsync(label: string, values: readonly number[], result: Readonly<Record<string, unknown>> = {}): Promise<void> {
    const part = SpecPart.parse(label);
    assert.ok(!Object.isNull(part));
    const coverage = path.join(this.root, "raw", String(part.part));
    for (const value of values) {
      const run = spawnSync(process.execPath, ["--input-type=module", "--eval", `import { choose } from "@noldova/teamrun.sample/sample.js"; choose(${value});`],
        { cwd: this.root, env: { ...process.env, NODE_V8_COVERAGE: coverage }, encoding: "utf8" });
      assert.equal(run.status, 0, run.stderr);
    }
    const resultFile = path.join(this.root, `result-${part.part}.json`);
    writeFileSync(resultFile, JSON.stringify({ discovered: 3, selected: part.part, passed: part.part, failed: 0, skipped: 0, unreached: 0, skips: [], files: [`sample/${part.part}.test.js`],
      tests: PartedRoot.TESTS, ran: part.isFirst ? PartedRoot.TESTS.slice(0, 1) : PartedRoot.TESTS.slice(1), ...result }));
    const scope = new PackageCoverageScope(new BuildLayout(this.root), await new PackageCatalog(this.root).listPackagesAsync());
    await new PackageTestPart(path.join(this.parts, `part-macos-x64-${part.part}`)).writeAsync(part, await CheckedOutCode.readAsync(this.root, new Git(this.root, this.runner)), resultFile, coverage, scope.projects);
  }

  public async mergeAsync(parts: number = 2): Promise<{ readonly isPassing: boolean; readonly text: string }> {
    let text = "";
    const output = new Writable({ write: (chunk, _encoding, done): void => { text += String(chunk); done(); } });
    const isPassing = await new PackageTestMerge(this.root, this.runner, output, {}).runAsync(this.parts, parts);
    return { isPassing, text };
  }

  public dispose(): void {
    rmSync(this.root, { recursive: true, force: true });
  }
}

describe("PackageTestMerge", () => {
  const roots: PartedRoot[] = [];
  const createAsync = async (): Promise<PartedRoot> => {
    const root = new PartedRoot();
    roots.push(root);
    await root.commitAsync();
    return root;
  };

  afterEach(() => {
    for (const root of roots.splice(0))
      root.dispose();
  });

  it("passes when the parts together cover a file that neither covers alone, and adds up their tests", async () => {
    const root = await createAsync();
    await root.keepAsync("1/2", [2, 2]);
    await root.keepAsync("2/2", [1]);

    const { isPassing, text } = await root.mergeAsync();

    assert.match(text, /Package tests: 3 discovered, 3 executed, 3 passed, 0 failed, 0 skipped, 0 unselected, 0 unreached; coverage 100\.0% of 1 files\./u);
    assert.equal(isPassing, true, text);
  });

  it("fails when code stays uncovered in every part", async () => {
    const root = await createAsync();
    await root.keepAsync("1/2", [2]);
    await root.keepAsync("2/2", [2]);

    const { isPassing, text } = await root.mergeAsync();

    assert.equal(isPassing, false);
    assert.match(text, /sample\.js/u);
    assert.match(text, /coverage 0\.0% of 1 files\./u);
  });

  it("fails when a part is missing, when a test file ran twice and when a test ran in no part", async () => {
    const missing = await createAsync();
    await missing.keepAsync("1/2", [2]);
    const twice = await createAsync();
    await twice.keepAsync("1/2", [2]);
    await twice.keepAsync("2/2", [1], { ran: PartedRoot.TESTS });
    const none = await createAsync();
    await none.keepAsync("1/2", [2]);
    await none.keepAsync("2/2", [1], { selected: 1, passed: 1, ran: PartedRoot.TESTS.slice(2) });

    const runs = [await missing.mergeAsync(), await twice.mergeAsync(), await none.mergeAsync()];

    assert.deepEqual(runs, [
      { isPassing: false, text: "The package tests ran in the parts 1/2, 2/2, but the folder holds 1/2.\n" },
      { isPassing: false, text: "sample › Tests.first ran more than once.\n" },
      { isPassing: false, text: "The parts together didn't run the package tests they discovered: 1 differ, such as sample › Tests.second.\n" }
    ]);
  });

  it("refuses parts that discovered as many tests but not the same ones", async () => {
    const root = await createAsync();
    await root.keepAsync("1/2", [2]);
    await root.keepAsync("2/2", [1], { tests: ["sample › Tests.renamed", ...PartedRoot.TESTS.slice(1)] });

    assert.deepEqual(await root.mergeAsync(), { isPassing: false, text: "The parts discovered different package tests, such as sample › Tests.renamed.\n" });
  });

  it("refuses a part of another commit, and parts with different uncommitted changes", async () => {
    const committed = await createAsync();
    await committed.keepAsync("1/2", [2]);
    await committed.keepAsync("2/2", [1]);
    await committed.commitAsync();
    const changed = await createAsync();
    await changed.keepAsync("1/2", [2]);
    changed.writeManifest({ isolatedTests: ["other.test.ts"] });
    await changed.keepAsync("2/2", [1]);

    const [older, dirty] = [await committed.mergeAsync(), await changed.mergeAsync()];

    assert.equal(older.isPassing, false);
    assert.match(older.text, /^Part 1\/2 ran the package tests of commit [0-9a-f]{40}, but commit [0-9a-f]{40} is checked out\.\n$/u);
    assert.deepEqual(dirty, { isPassing: false, text: "Part 1/2 ran the package tests with other uncommitted changes than the checkout has now.\n" });
  });

  it("refuses the parts once a tracked test changed after both ran, and a part that ran before an untracked test changed, though the tests' names stay the same", async () => {
    const tracked = await createAsync();
    await tracked.keepAsync("1/2", [2]);
    await tracked.keepAsync("2/2", [1]);
    tracked.writeTest("tracked.test.ts", "assert.equal(choose(2), \"small\");\n");
    const untracked = await createAsync();
    untracked.writeTest("untracked.test.ts", "assert.equal(choose(1), \"small\");\n");
    await untracked.keepAsync("1/2", [2]);
    untracked.writeTest("untracked.test.ts", "assert.equal(choose(1), \"large\");\n");
    await untracked.keepAsync("2/2", [1]);

    assert.deepEqual([await tracked.mergeAsync(), await untracked.mergeAsync()], [
      { isPassing: false, text: "Part 1/2 ran the package tests with other uncommitted changes than the checkout has now.\n" },
      { isPassing: false, text: "Part 1/2 ran the package tests with other uncommitted changes than the checkout has now.\n" }
    ]);
  });

  it("passes when the parts and the checkout have the same uncommitted changes, an untracked test among them", async () => {
    const root = await createAsync();
    root.writeTest("tracked.test.ts", "assert.equal(choose(3), \"large\");\n");
    root.writeTest("untracked.test.ts", "assert.equal(choose(1), \"small\");\n");
    await root.keepAsync("1/2", [2]);
    await root.keepAsync("2/2", [1]);

    const { isPassing, text } = await root.mergeAsync();

    assert.equal(isPassing, true, text);
  });

  it("fails when a fully covered package excludes files from coverage, as a whole run does", async () => {
    const root = await createAsync();
    root.writeManifest({ coverageExclusions: ["src/sample.ts"] });
    await root.keepAsync("1/2", [2]);
    await root.keepAsync("2/2", [1]);

    const { isPassing, text } = await root.mergeAsync();

    assert.match(text, /@noldova\/teamrun\.sample exclude files from coverage/u);
    assert.match(text, /coverage 100\.0% of 1 files\./u);
    assert.equal(isPassing, false);
  });

  it("fails when a part's test failed", async () => {
    const root = await createAsync();
    await root.keepAsync("1/2", [2]);
    await root.keepAsync("2/2", [1], { passed: 1, failed: 1 });

    assert.equal((await root.mergeAsync()).isPassing, false);
  });

  it("refuses the coverage of a file that isn't the one the part measured", async () => {
    const root = await createAsync();
    await root.keepAsync("1/2", [2]);
    await root.keepAsync("2/2", [1]);
    root.writeSample("export const choose = () => \"other\";\n");

    assert.deepEqual(await root.mergeAsync(), { isPassing: false, text: "@noldova/teamrun.sample/sample.js isn't the file the part measured, so its coverage can't be merged.\n" });
  });
});
