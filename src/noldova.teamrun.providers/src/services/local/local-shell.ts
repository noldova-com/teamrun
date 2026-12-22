/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { ProcessCommand } from "../../models/process-command.js";
import { Resources } from "../../resources.js";
import { LocalResources } from "./local-resources.js";

export class LocalShell {
  public static readonly modules: string = "if ($ExecutionContext.SessionState.LanguageMode -eq 'FullLanguage') { 'Utility', 'Management' | ForEach-Object { "
    + "try { Import-Module ($PSHOME + '\\Modules\\Microsoft.PowerShell.' + $_) -ErrorAction Ignore } catch { } }; $Error.Clear() }; ";
  public static readonly powershellArguments: readonly string[] = ["-NoProfile", "-NonInteractive", "-Command"];
  private static readonly mustComeFirst: RegExp =
    /^(?:\s|#[^\n]*(?:\n|$)|<#[\s\S]*?#>)*(?:using\s|(?:\[[^\]]*\]\s*)*param\s*\(|(?:begin|process|end|dynamicparam)\s*\{)/iu;

  public static commandOf(text: string, platform: string): ProcessCommand {
    return platform === LocalResources.windowsPlatform
      ? new ProcessCommand(Resources.powershellExecutable, [...LocalShell.powershellArguments, LocalShell.withModules(text)])
      : new ProcessCommand(LocalResources.posixShell, ["-c", text]);
  }

  private static withModules(text: string): string {
    return LocalShell.mustComeFirst.test(text) ? text : LocalShell.modules + text;
  }
}
