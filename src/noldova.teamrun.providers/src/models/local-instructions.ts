/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { LocalResources } from "../services/local/local-resources.js";

export class LocalInstructions {
  public readonly fixed: string;
  public readonly chat: string;

  private constructor(fixed: string, chat: string) {
    this.fixed = fixed;
    this.chat = chat;
  }

  public static split(instructions: string, workingDirectory: string): LocalInstructions {
    const lines = instructions.split("\n");
    const chat = lines.filter(t => LocalInstructions.isChatLine(t, workingDirectory));
    const fixed = lines.filter(t => !LocalInstructions.isChatLine(t, workingDirectory));
    return new LocalInstructions(fixed.join("\n").replace(LocalResources.blankLinesPattern, "\n\n").trim(), chat.join("\n").trim());
  }

  private static isChatLine(line: string, workingDirectory: string): boolean {
    return LocalResources.chatIdPattern.test(line) || (workingDirectory.length > 0 && line.includes(workingDirectory));
  }
}
