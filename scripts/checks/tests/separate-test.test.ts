/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import path from "node:path";
import { afterEach, describe, it } from "node:test";

import { SeparateTestFolders } from "./fixtures/separate-test-folders.fixture.ts";

describe("npm test's Angular tests in a job of their own", () => {
  const folders = new SeparateTestFolders();

  afterEach(() => {
    folders.remove();
  });

  it("are left out of the run when NOLDOVA_SEPARATE_TEST is angular, and kept in it otherwise", async () => {
    const separate = await folders.runAsync([], { NOLDOVA_SEPARATE_TEST: "angular" });
    const whole = await folders.runAsync([], { NOLDOVA_SEPARATE_TEST: "" });

    assert.equal(separate.stopped, "Angular cdk copy rules, Packages, Same archives, Copy list, Package tests and coverage, Script types, Script tests");
    assert.equal(whole.stopped, "Angular cdk copy rules, Packages, Same archives, Copy list, Package tests and coverage, Failure screenshots, Angular tests and coverage, Script types, Script tests");
  });

  it("runs the Failure screenshots check before the Angular tests in npm test -- angular, so its fixture's browser starts before the Angular tests load the machine, and writes what the Angular tests print into the run's own output", async () => {
    const run = await folders.runAngularAsync();

    const screenshots = run.text.indexOf("\nFailure screenshots\n");
    const angular = run.text.indexOf("\nAngular tests and coverage\n");
    assert.equal(run.exitCode, 1);
    assert.equal(screenshots >= 0 && angular > screenshots, true, run.text);
    assert.equal(run.text.includes(path.join(run.root, "node_modules", "@angular", "cli", "bin", "ng.js")), true, run.text);
  });

  it("takes the skip options the shared build-and-test workflow passes, and runs the same checks", async () => {
    const run = await folders.runAsync(["--skip-test-details", "--skip-coverage-details"], { NOLDOVA_SEPARATE_TEST: "angular" });

    assert.equal(run.exitCode, 1);
    assert.doesNotMatch(run.text, /Usage: npm test/u);
    assert.equal(run.stopped, "Angular cdk copy rules, Packages, Same archives, Copy list, Package tests and coverage, Script types, Script tests");
  });

  it("runs every check in part 1 and only the package tests in a later part", async () => {
    const first = await folders.runAsync(["--shard=1/2"], { NOLDOVA_SEPARATE_TEST: "angular" });
    const second = await folders.runAsync(["--shard=2/2"], { NOLDOVA_SEPARATE_TEST: "angular" });

    assert.equal(first.stopped, "Angular cdk copy rules, Packages, Same archives, Copy list, Package tests and coverage, Script types, Script tests");
    assert.match(second.text, /^Part 2\/2 runs its share of the package tests; part 1 runs the other checks\.\n\nPackage tests and coverage\n/u);
    assert.match(second.text, /\n\d of 1 checks passed\.\n/u);
  });

  it("refuses a NOLDOVA_SEPARATE_TEST other than angular before any check runs", async () => {
    const run = await folders.runAsync([], { NOLDOVA_SEPARATE_TEST: "docs" });

    assert.equal(run.exitCode, 2);
    assert.equal(run.text, "NOLDOVA_SEPARATE_TEST names the tests that run in a job of their own, which npm test leaves out; it takes only angular, not \"docs\".\n"
      + "Usage: npm test [-- documents | angular [--shard=<part>/<parts> | --merge <folder>] "
      + "| [--filter <text>]... [--repeat <count>] [--rerun-failed] [--shard=<part>/<parts>] [--skip-test-details] [--skip-coverage-details]]\n");
  });

  it("refuses angular with another option", async () => {
    const run = await folders.runAsync(["angular", "--rerun-failed"], {});

    assert.equal(run.exitCode, 2);
    assert.match(run.text, /^angular takes no other option but --shard=<part>\/<parts> or --merge <folder>\.\nUsage: npm test /);
  });
});
