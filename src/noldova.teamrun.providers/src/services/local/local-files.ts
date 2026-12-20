/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFileSync } from "node:fs";
import "@noldova/context.core";
import type { MessageAttachment } from "@noldova/teamrun.protocol";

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
      texts.push(LocalResources.formatFile(file.name, text));
    }
    return texts;
  }

  private static textOf(file: MessageAttachment, characters: number): string | null {
    if (file.size > characters * LocalResources.mostBytesPerCharacter)
      return null;
    const bytes = readFileSync(file.path);
    try {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      return text.length > characters || text.includes("\0") ? null : text;
    }
    catch (error) {
      if (!(error instanceof TypeError))
        throw error;
      return null;
    }
  }
}
