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
  public static readonly powershellArguments: readonly string[] = ["-NoProfile", "-NonInteractive", "-Command"];
  public static readonly moduleSearch: string = "try { [Diagnostics.Process]::GetCurrentProcess().PriorityClass = 'Idle' } catch { }; $from = [datetime]::Now; "
    + "$null = Get-Command TeamRun-NoSuchCommand -ErrorAction Ignore; if (([datetime]::Now - $from).TotalSeconds -ge 2) { Start-Sleep -Seconds 15 }";
  private static readonly quotedLength: number = 69;
  public static readonly modules: string = "if ($ExecutionContext.SessionState.LanguageMode -eq 'FullLanguage') { 'Utility', 'Management' | ForEach-Object { "
    + "try { Import-Module ($PSHOME + '\\Modules\\Microsoft.PowerShell.' + $_) -ErrorAction Ignore } catch { } }; "
    + "try { [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false) } catch { }; $Error.Clear() }; "
    + " ".repeat(LocalShell.quotedLength);
  private static readonly firstWords: ReadonlyMap<string, string> = new Map<string, string>([
    ["using", String.empty], ["param", "("], ["begin", "{"], ["process", "{"], ["end", "{"], ["dynamicparam", "{"]
  ]);

  public static commandOf(text: string, platform: string): ProcessCommand {
    return platform === LocalResources.windowsPlatform
      ? new ProcessCommand(Resources.powershellExecutable, [...LocalShell.powershellArguments, LocalShell.withModules(text)])
      : new ProcessCommand(LocalResources.posixShell, ["-c", text]);
  }

  private static withModules(text: string): string {
    return LocalShell.mustComeFirst(text) ? text : LocalShell.modules + text;
  }

  private static mustComeFirst(text: string): boolean {
    const start = LocalShell.skipBlank(text, 0);
    if (text.startsWith("[", start))
      return text.toLowerCase().includes("param", start);
    return [...LocalShell.firstWords].some(([word, next]) => text.slice(start, start + word.length).toLowerCase() === word
      && text.startsWith(next, LocalShell.skipBlank(text, start + word.length)));
  }

  private static skipBlank(text: string, from: number): number {
    let index = from;
    while (index < text.length)
      if (text.startsWith("<#", index))
        index = LocalShell.after(text, "#>", index + 2);
      else if (text.startsWith("#", index))
        index = LocalShell.after(text, "\n", index);
      else if (text.charAt(index).trim().length === 0 || text.startsWith("`", index))
        index++;
      else
        break;
    return index;
  }

  private static after(text: string, end: string, from: number): number {
    const found = text.indexOf(end, from);
    return found < 0 ? text.length : found + end.length;
  }
}
