/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { FolderShowLabel } from "../../../src/app/models/folder-show-label";

describe("FolderShowLabel", () => {
  it("names the system's file manager for each platform, and the folder itself on any other", () => {
    expect(["MacIntel", "Win32", "Linux x86_64", String.empty].map(t => FolderShowLabel.of(t)))
      .toEqual(["Show in Finder", "Show in File Explorer", "Open containing folder", "Open containing folder"]);
    expect(["MacIntel", "Win32", "Linux x86_64"].map(t => FolderShowLabel.ofFolder(t)))
      .toEqual(["Show in Finder", "Show in File Explorer", "Show in the file manager"]);
  });
});
