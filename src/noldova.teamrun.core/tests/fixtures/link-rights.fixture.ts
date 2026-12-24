/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { symlinkSync } from "node:fs";
import { join } from "node:path";

import { Resources } from "@noldova/teamrun.core";

import { TemporaryDataDirectory } from "./temporary-data-directory.fixture.js";

export class LinkRights {
  public static readonly missing: string = "This account lacks the right to create symbolic links, which a file link needs on Windows.";

  public static canMakeFileLinks(): boolean {
    using directory = new TemporaryDataDirectory();
    try {
      symlinkSync("target", join(directory.path, "link"), "file");
      return true;
    }
    catch (error) {
      if (Resources.formatFailureReason(error) === "EPERM")
        return false;
      throw error;
    }
  }
}
