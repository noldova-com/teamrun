/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { UpdateCheckOptions } from "../update-check-options.ts";

describe("UpdateCheckOptions", () => {
  it("reads the last release's package and the new one, from the folder the command runs in", () => {
    const options = UpdateCheckOptions.parse(["old.pkg", "/packages/new.pkg"], "/work");

    assert.deepEqual([options?.released, options?.next].map(t => t?.replace(/^[A-Z]:/, "").replaceAll("\\", "/")), ["/work/old.pkg", "/packages/new.pkg"]);
  });

  it("refuses one file, a third one, the same one twice and a file that is no package", () => {
    for (const args of [[], ["old.pkg"], ["old.pkg", "new.pkg", "more.pkg"], ["old.pkg", "./old.pkg"], ["old.pkg", "new.zip"]])
      assert.equal(UpdateCheckOptions.parse(args, "/work"), null);
  });
});
