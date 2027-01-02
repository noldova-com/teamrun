/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { FolderPlace } from "../../../src/app/models/folder-place";

describe("FolderPlace", () => {
  it.each([["/work/site", "/work/site", true], ["/work/site/src", "/work/site", true], ["D:\\site\\src", "D:\\site", true], ["/work/site-old", "/work/site", false],
    ["/work", "/work/site", false]])("says whether %s is in %s: %s", (folder, root, isWithin) => {
    expect(FolderPlace.isWithin(folder, root)).toBe(isWithin);
  });
});
