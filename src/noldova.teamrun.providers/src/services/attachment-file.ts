/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";

import { HeldDatabaseException, HeldDatabases } from "@noldova/teamrun.core";
import type { MessageAttachment } from "@noldova/teamrun.protocol";

export class AttachmentFile {
  public static read(attachment: MessageAttachment): Buffer {
    HeldDatabases.refuse(attachment.path);
    return readFileSync(attachment.path);
  }

  public static async readAsync(attachment: MessageAttachment): Promise<Buffer> {
    if (await HeldDatabases.includesAsync(attachment.path))
      throw new HeldDatabaseException();
    return readFile(attachment.path);
  }
}
