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
import { PackageCoverageScope } from "../package-coverage-scope.ts";
import { PackageTestMerge } from "../package-test-merge.ts";
import { PackageTestPart } from "../package-test-part.ts";

class PartedRoot {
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
  private readonly production: string = path.join(this.root, "node_modules", "@noldova", "teamrun.sample");

  public constructor() {
    mkdirSync(path.join(this.root, "src", "noldova.teamrun.sample", "src"), { recursive: true });
    writeFileSync(path.join(this.root, "src", "noldova.teamrun.sample", "package.json"), JSON.stringify({ name: "@noldova/teamrun.sample", version: "__VERSION__", private: true }));
    mkdirSync(this.production, { recursive: true });
    writeFileSync(path.join(this.production, "package.json"), JSON.stringify({ type: "module" }));
    this.writeSample(PartedRoot.SAMPLE);
    mkdirSync(this.parts);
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
    writeFileSync(resultFile, JSON.stringify({ discovered: 3, selected: part.part, passed: part.part, failed: 0, skipped: 0, unreached: 0, skips: [], files: [`sample/${part.part}.test.js`], ...result }));
    const scope = new PackageCoverageScope(new BuildLayout(this.root), await new PackageCatalog(this.root).listPackagesAsync());
    await new PackageTestPart(path.join(this.parts, `part-macos-x64-${part.part}`)).writeAsync(part, resultFile, coverage, scope.projects);
  }

  public async mergeAsync(parts: number = 2): Promise<{ readonly isPassing: boolean; readonly text: string }> {
    let text = "";
    const output = new Writable({ write: (chunk, _encoding, done): void => { text += String(chunk); done(); } });
    const isPassing = await new PackageTestMerge(this.root, output, {}).runAsync(this.parts, parts);
    return { isPassing, text };
  }

  public dispose(): void {
    rmSync(this.root, { recursive: true, force: true });
  }
}

describe("PackageTestMerge", () => {
  const roots: PartedRoot[] = [];
  const create = (): PartedRoot => {
    const root = new PartedRoot();
    roots.push(root);
    return root;
  };

  afterEach(() => {
    for (const root of roots.splice(0))
      root.dispose();
  });

  it("passes when the parts together cover a file that neither covers alone, and adds up their tests", async () => {
    const root = create();
    await root.keepAsync("1/2", [2, 2]);
    await root.keepAsync("2/2", [1]);

    const { isPassing, text } = await root.mergeAsync();

    assert.match(text, /Package tests: 3 discovered, 3 executed, 3 passed, 0 failed, 0 skipped, 0 unselected, 0 unreached; coverage 100\.0% of 1 files\./u);
    assert.equal(isPassing, true, text);
  });

  it("fails when code stays uncovered in every part", async () => {
    const root = create();
    await root.keepAsync("1/2", [2]);
    await root.keepAsync("2/2", [2]);

    const { isPassing, text } = await root.mergeAsync();

    assert.equal(isPassing, false);
    assert.match(text, /sample\.js/u);
    assert.match(text, /coverage 0\.0% of 1 files\./u);
  });

  it("fails when a part is missing, when a test file ran twice and when a test ran in no part", async () => {
    const missing = create();
    await missing.keepAsync("1/2", [2]);
    const twice = create();
    await twice.keepAsync("1/2", [2], { files: ["sample/same.test.js"] });
    await twice.keepAsync("2/2", [1], { files: ["sample/same.test.js"] });
    const none = create();
    await none.keepAsync("1/2", [2]);
    await none.keepAsync("2/2", [1], { selected: 1, passed: 1 });

    const runs = [await missing.mergeAsync(), await twice.mergeAsync(), await none.mergeAsync()];

    assert.deepEqual(runs, [
      { isPassing: false, text: "The package tests ran in the parts 1/2, 2/2, but the folder holds 1/2.\n" },
      { isPassing: false, text: "More than one part ran sample/same.test.js.\n" },
      { isPassing: false, text: "The parts chose 2 of the 3 package tests they discovered.\n" }
    ]);
  });

  it("fails when a part's test failed", async () => {
    const root = create();
    await root.keepAsync("1/2", [2]);
    await root.keepAsync("2/2", [1], { passed: 1, failed: 1 });

    assert.equal((await root.mergeAsync()).isPassing, false);
  });

  it("refuses the coverage of a file that isn't the one the part measured", async () => {
    const root = create();
    await root.keepAsync("1/2", [2]);
    await root.keepAsync("2/2", [1]);
    root.writeSample("export const choose = () => \"other\";\n");

    assert.deepEqual(await root.mergeAsync(), { isPassing: false, text: "@noldova/teamrun.sample/sample.js isn't the file the part measured, so its coverage can't be merged.\n" });
  });
});
