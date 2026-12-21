/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ShellCall } from "../../../src/app/models/shell-call";

describe("ShellCall", () => {
  it.each([
    ["a single-quoted script", "/bin/zsh -lc 'git fetch origin main'", "git fetch origin main"],
    ["a double-quoted script with escapes", "bash -c \"echo \\\"a b\\\" \\$HOME\"", "echo \"a b\" $HOME"],
    ["a script in several quoted parts", "sh -c 'it'\\''s here'", "it's here"],
    ["a bare word", "bash -c ls", "ls"],
    ["PowerShell with its encoding line", "powershell.exe -NoProfile -Command \"[Console]::OutputEncoding = [Text.Encoding]::UTF8;\nGet-Date\"", "Get-Date"],
    ["PowerShell without quotes", "pwsh -c Get-Date -Format o", "Get-Date -Format o"],
    ["cmd", "cmd.exe /d /s /c \"npm test\"", "npm test"],
    ["no shell", "npm test", "npm test"],
    ["an empty script", "bash -c ''", "bash -c ''"],
    ["a shell with more after its script", "bash -c 'ls' extra", "bash -c 'ls' extra"]
  ])("gives the script of %s", (_name, command, script) => {
    expect(ShellCall.scriptOf(command)).toBe(script);
  });
});
