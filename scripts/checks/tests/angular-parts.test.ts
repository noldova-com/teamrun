/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, it } from "node:test";

import { AngularPartsFolder } from "./fixtures/angular-parts-folder.fixture.ts";

describe("npm test -- angular in parts", () => {
  const folders = new AngularPartsFolder();
  const thresholds = { statements: 100, branches: 100 };

  afterEach(() => {
    folders.remove();
  });

  it("runs a later part's spec files, here the longest one though it is the smallest, with the part configuration and coverage, leaving the Failure screenshots to part 1", async () => {
    const root = folders.create(thresholds);

    const run = await folders.runAsync(root, ["--shard=2/2"]);

    assert.equal(run.exitCode, 0, run.text);
    assert.deepEqual(AngularPartsFolder.cliArguments(root), ["test", "--configuration=part", "--output-file", path.join(root, "_build", "angular-tests.json"),
      "--include", "app/c.spec.ts"]);
    assert.equal(run.text.includes("\nFailure screenshots\n"), false, run.text);
    assert.match(run.text, /Running part 2\/2 of the Angular tests: 1 spec files, about 300 s of tests by angular-spec-times\.json/u);
    assert.match(run.text, /Angular tests: 1 discovered, 1 executed, 1 passed, 0 failed, 0 skipped, 0 unselected, 0 unreached; coverage Not measured\./u);
  });

  it("runs the Failure screenshots check before part 1, which builds the app too and so takes the spec files with less time, by their size when none is recorded", async () => {
    const root = folders.create(thresholds);

    const run = await folders.runAsync(root, ["--shard=1/2"]);

    const screenshots = run.text.indexOf("\nFailure screenshots\n");
    assert.equal(screenshots >= 0 && run.text.indexOf("\nAngular tests and coverage\n") > screenshots, true, run.text);
    assert.deepEqual(AngularPartsFolder.cliArguments(root).slice(-4), ["--include", "app/a.spec.ts", "--include", "app/b.spec.ts"]);
    assert.match(run.text, /Running part 1\/2 of the Angular tests: 2 spec files, about 5 s of tests by angular-spec-times\.json, 2 of them by their size\./u);
    assert.match(run.text, /Angular tests and coverage: passed/u);
  });

  it("merges the parts' blob reports with angular.json's coverage thresholds and reporters, and records the whole run's totals", async () => {
    const root = folders.create(thresholds);

    const run = await folders.runAsync(root, ["--merge", "parts"]);

    const merged = path.join(root, "_build", "angular-merged-blobs");
    assert.equal(run.exitCode, 0, run.text);
    assert.deepEqual(AngularPartsFolder.cliArguments(root), ["run", "--config", "vitest.merge.config.mts", `--merge-reports=${merged}`,
      "--outputFile", path.join(root, "_build", "angular-tests.json"), "--coverage.thresholds.statements=100", "--coverage.thresholds.branches=100",
      "--coverage.reporter=text", "--coverage.reporter=json-summary"]);
    assert.deepEqual(readdirSync(merged).sort(), ["part-1.json", "part-2.json"]);
    assert.deepEqual(readdirSync(merged).map(t => readFileSync(path.join(merged, t), "utf8")).sort(), ["[\"one\"]\n", "[\"two\"]\n"]);
    assert.equal(run.text.includes("\nFailure screenshots\n"), false, run.text);
    assert.match(run.text, /Merging the blob reports of 2 parts of the Angular tests\./u);
    assert.match(run.text, /Angular tests: 3 discovered, 3 executed, 3 passed, 0 failed, 0 skipped, 0 unselected, 0 unreached; coverage 100\.0% of 10 /u);
    assert.equal(existsSync(path.join(root, "_build", "totals", "angular.json")), true);
  });

  it("lists the tests close to their own time limit after a merge, slowest for its limit first, in the log, as a warning and in the job's summary, and still passes", async () => {
    const root = folders.create(thresholds);
    const summary = path.join(root, "summary.md");

    const run = await folders.runAsync(root, ["--merge", "parts"], { GITHUB_ACTIONS: "true", GITHUB_STEP_SUMMARY: summary });

    assert.equal(run.exitCode, 0, run.text);
    assert.equal(run.text.includes(`\n${AngularPartsFolder.SLOW_LIST}::warning::Window tests close to their time limit: 2. The job's summary lists them.\n`), true, run.text);
    assert.match(readFileSync(summary, "utf8"),
      /\n\| works \| app\/c\.spec\.ts \| 7\.5 s \| 15\.0 s \|\n\| a &lt;b&gt; &#124; works \| app\/a\.spec\.ts \| 28\.0 s \| 60\.0 s \|\n/u);
  });

  it("lists them in the log alone outside a workflow, after a merge and after a run without parts", async () => {
    const root = folders.create(thresholds);

    const runs = [await folders.runAsync(root, ["--merge", "parts"]), await folders.runAsync(root, [])];

    for (const run of runs) {
      assert.match(run.text, /\nAngular tests and coverage: passed/u);
      assert.equal(run.text.includes(`\n${AngularPartsFolder.SLOW_LIST}`), true, run.text);
      assert.doesNotMatch(run.text, /::warning::/u);
    }
  });

  it("leaves the list to the merge in a part", async () => {
    const root = folders.create(thresholds);

    const runs = [await folders.runAsync(root, ["--shard=1/2"]), await folders.runAsync(root, ["--shard=2/2"])];

    for (const run of runs) {
      assert.match(run.text, /\nAngular tests and coverage: passed/u);
      assert.doesNotMatch(run.text, /close to their time limit/u);
    }
  });

  it("fails a merge of a folder that holds no blob report, before it runs Vitest", async () => {
    const root = folders.create(thresholds);

    const run = await folders.runAsync(root, ["--merge", "empty"]);

    assert.equal(run.exitCode, 1);
    assert.match(run.text, /empty holds no blob report of the Angular tests' parts\./u);
    assert.equal(existsSync(path.join(root, "_build", "cli-run.json")), false);
  });

  it("fails a merge when angular.json gives a coverage threshold that is not a number, true or false", async () => {
    const root = folders.create({ statements: "100" });

    const run = await folders.runAsync(root, ["--merge", "parts"]);

    assert.equal(run.exitCode, 1);
    assert.match(run.text, /src\/angular\.json gives the coverage threshold statements "100", not a number, true or false\./u);
  });

  it("fails a merge when angular.json's coverage reporters are not all names, and passes no reporter when it gives none", async () => {
    const listed = folders.create(thresholds);
    const unlisted = folders.create(thresholds);
    AngularPartsFolder.writeOptions(listed, { include: ["app/**/*.spec.ts"], coverageReporters: ["text", 1] });
    AngularPartsFolder.writeOptions(unlisted, { include: ["app/**/*.spec.ts"] });

    const failed = await folders.runAsync(listed, ["--merge", "parts"]);
    const passed = await folders.runAsync(unlisted, ["--merge", "parts"]);

    assert.equal(failed.exitCode, 1);
    assert.match(failed.text, /src\/angular\.json names its coverage reporters as a list that is not all names\./u);
    assert.equal(passed.exitCode, 0, passed.text);
    assert.deepEqual(AngularPartsFolder.cliArguments(unlisted).slice(-2), ["--outputFile", path.join(unlisted, "_build", "angular-tests.json")]);
  });
});
