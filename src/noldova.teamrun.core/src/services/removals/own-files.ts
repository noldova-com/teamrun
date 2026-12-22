/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { lstatSync, realpathSync } from "node:fs";
import { join } from "node:path";

import "@noldova/context.core";

import { OutsideDataFolderException } from "../../exceptions/outside-data-folder.exception.js";
import { AttachmentNames } from "./attachment-names.js";

export class OwnFiles {
  public static find(dataDirectory: string, names: readonly string[]): string | null {
    names.forEach(t => OwnFiles.requireName(t));
    let path = dataDirectory;
    for (const [index, name] of names.entries()) {
      path = join(path, name);
      const found = lstatSync(path, { throwIfNoEntry: false });
      if (Object.isUndefined(found))
        return null;
      if (!found.isSymbolicLink())
        continue;
      if (index > 0)
        throw new OutsideDataFolderException();
      path = realpathSync(path);
    }
    return path;
  }

  private static requireName(name: string): void {
    if (!AttachmentNames.isName(name))
      throw new OutsideDataFolderException();
  }
}
