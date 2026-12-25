/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { isUtf8 } from "node:buffer";
import { randomBytes } from "node:crypto";
import "@noldova/context.core";
import { Resources as CoreResources } from "@noldova/teamrun.core";
import type { MessageAttachment } from "@noldova/teamrun.protocol";

import { AttachmentFile } from "../attachment-file.js";
import { LocalResources } from "./local-resources.js";

export class LocalFiles {
  public static textsOf(files: readonly MessageAttachment[], characters: number): readonly string[] {
    const texts: string[] = [];
    let left = characters;
    for (const file of files) {
      const text = LocalFiles.textOf(file, left);
      if (Object.isNull(text))
        continue;
      left -= text.length;
      texts.push(LocalResources.formatFile(file.name, text, randomBytes(CoreResources.outsideTagIdBytes).toString("base64url")));
    }
    return texts;
  }

  private static textOf(file: MessageAttachment, characters: number): string | null {
    if (file.size > characters * LocalResources.mostBytesPerCharacter)
      return null;
    const bytes = AttachmentFile.read(file);
    if (!isUtf8(bytes))
      return null;
    const text = new TextDecoder().decode(bytes);
    return text.length > characters || text.includes("\0") ? null : text;
  }
}
