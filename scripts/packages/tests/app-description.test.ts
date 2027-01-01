/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

describe("The app's package.json", () => {
  it("describes the app in plain characters with no quote, which the packager would turn into a curly one that App Center can't show", () => {
    const text = readFileSync(path.join(import.meta.dirname, "..", "..", "..", "app", "package.json"), "utf8");
    const descriptions = [...text.matchAll(/^ *"description": "(.*)",$/gmu)].map(t => t[1] ?? "");

    assert.equal(descriptions.length, 2);
    assert.deepEqual(descriptions.filter(t => !/^[ !#-&(-[\]-~]+$/u.test(t)), []);
  });
});
