/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";

export class ShellCall {
  public static scriptOf(command: string): string {
    const posix = Resources.posixShellCall.exec(command)?.[1];
    const script = Object.isUndefined(posix) ? ShellCall.windowsScriptOf(command) : ShellCall.unquoted(posix);
    return Object.isNull(script) || String.isNullOrWhitespace(script) ? command : script;
  }

  private static windowsScriptOf(command: string): string | null {
    const powerShell = Resources.powerShellCall.exec(command)?.[1];
    const script = powerShell ?? Resources.cmdShellCall.exec(command)?.[1];
    if (Object.isUndefined(script))
      return null;
    const word = Resources.shellQuotedWord.test(script) ? ShellCall.unquoted(script) : null;
    return Object.isUndefined(powerShell) ? word : (word ?? script).replace(ProtocolResources.powerShellEncodingLinePattern, String.empty);
  }

  private static unquoted(word: string): string {
    return word.replaceAll(Resources.shellWordParts, (_part: string, single?: string, double?: string, escaped?: string) =>
      single ?? double?.replaceAll(Resources.shellDoubleQuotedEscapes, "$1") ?? String(escaped));
  }
}
