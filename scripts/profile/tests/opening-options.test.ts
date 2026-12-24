/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { OpeningOptions } from "../opening-options.ts";

describe("OpeningOptions", () => {
  it("compares with the last release in ten starts by default", () => {
    assert.deepEqual(OpeningOptions.parse([]), new OpeningOptions(10, null));
  });

  it("reads the starts and the release in any order", () => {
    assert.deepEqual(OpeningOptions.parse(["--release", "0.0.37", "--starts", "3"]), new OpeningOptions(3, "0.0.37"));
  });

  it("refuses an unknown option, a missing value and a value of another form", () => {
    for (const args of [["--other", "1"], ["--starts"], ["--starts", "0"], ["--starts", "100"], ["--release", "37"], ["3"]])
      assert.equal(OpeningOptions.parse(args), null);
  });
});
