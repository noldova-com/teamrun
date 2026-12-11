/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { FileMenuTarget } from "../../../src/app/models/file-menu-target";

describe("FileMenuTarget", () => {
  it("keeps the link a menu was opened on and the file's path", () => {
    const target = new FileMenuTarget("documents/ARCHITECTURE.md", "D:\\repo\\documents/ARCHITECTURE.md");

    expect([target.url, target.path]).toEqual(["documents/ARCHITECTURE.md", "D:\\repo\\documents/ARCHITECTURE.md"]);
  });
});
