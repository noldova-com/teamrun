/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { TestOptions } from "../../test-options.ts";
import { TestOptionsException } from "../../test-options.exception.ts";

describe("TestOptions", () => {
  const angularAlone = "angular takes no other option but --shard=<part>/<parts> or --merge <folder>.";
  const shardValue = "--shard takes a part and the parts, such as 2/3, with 2 to 8 parts.";
  const mergeValue = "--merge takes the folder that holds the parts' blob reports.";

  it("shows every test's and every file's details unless told to skip them", () => {
    const options = TestOptions.parse([]);

    assert.equal(options.skipsTestDetails, false);
    assert.equal(options.skipsCoverageDetails, false);
  });

  it("takes --skip-test-details and --skip-coverage-details, as the shared build-and-test workflow passes them", () => {
    const options = TestOptions.parse(["--skip-test-details", "--skip-coverage-details"]);

    assert.equal(options.skipsTestDetails, true);
    assert.equal(options.skipsCoverageDetails, true);
    assert.deepEqual(options.filters, []);
  });

  it("takes each skip option alone and with the other options", () => {
    const tests = TestOptions.parse(["--filter", "Tokens", "--skip-test-details", "--repeat", "2"]);
    const coverage = TestOptions.parse(["--skip-coverage-details", "--rerun-failed"]);

    assert.deepEqual([tests.skipsTestDetails, tests.skipsCoverageDetails, tests.filters, tests.repeat], [true, false, ["Tokens"], 2]);
    assert.deepEqual([coverage.skipsTestDetails, coverage.skipsCoverageDetails, coverage.isRerunningFailed], [false, true, true]);
  });

  it("refuses a skip option with documents or angular, which take no other option", () => {
    assert.throws(() => TestOptions.parse(["documents", "--skip-test-details"]), (error: unknown) => error instanceof TestOptionsException && error.message === "documents takes no other option.");
    assert.throws(() => TestOptions.parse(["angular", "--skip-coverage-details"]),
      (error: unknown) => error instanceof TestOptionsException && error.message === angularAlone);
  });

  it("runs the whole Angular tests with angular alone, a part of them with --shard, and merges the parts with --merge", () => {
    const whole = TestOptions.parse(["angular"]);
    const part = TestOptions.parse(["angular", "--shard=2/3"]);
    const merge = TestOptions.parse(["angular", "--merge", "_build/parts"]);

    assert.deepEqual([whole.isAngular, whole.angularPart, whole.mergedParts], [true, null, null]);
    assert.ok(!Object.isNull(part.angularPart));
    assert.deepEqual([part.isAngular, part.angularPart.label, part.angularPart.isFirst, part.mergedParts], [true, "2/3", false, null]);
    assert.deepEqual([merge.isAngular, merge.angularPart, merge.mergedParts], [true, null, "_build/parts"]);
  });

  it("refuses a --shard that is not a part of 2 to 8 parts, and a --merge without a folder", () => {
    for (const shard of ["--shard=", "--shard=3", "--shard=0/2", "--shard=3/2", "--shard=1/1", "--shard=1/9", "--shard=1/2/3", "--shard=a/2"])
      assert.throws(() => TestOptions.parse(["angular", shard]),
        (error: unknown) => error instanceof TestOptionsException && error.message === shardValue, shard);
    for (const merge of [["--merge"], ["--merge", " "], ["--merge", "--shard=1/2"]])
      assert.throws(() => TestOptions.parse(["angular", ...merge]),
        (error: unknown) => error instanceof TestOptionsException && error.message === mergeValue, merge.join(" "));
  });

  it("refuses --shard and --merge together, twice, or with another option", () => {
    const mixed = [["--shard=1/2", "--merge", "parts"], ["--merge", "parts", "--shard=1/2"], ["--shard=1/2", "--shard=2/2"], ["--rerun-failed", "--shard=1/2"]];
    for (const args of mixed)
      assert.throws(() => TestOptions.parse(["angular", ...args]),
        (error: unknown) => error instanceof TestOptionsException && error.message === angularAlone, args.join(" "));
  });

  it("still refuses an option npm test doesn't have", () => {
    assert.throws(() => TestOptions.parse(["--skip-details"]), (error: unknown) => error instanceof TestOptionsException && error.message === "\"--skip-details\" is not an option of npm test.");
  });
});
