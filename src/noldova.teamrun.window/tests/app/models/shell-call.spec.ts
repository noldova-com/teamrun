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

  it.each([
    ["\"C:\\\\Program Files\\\\PowerShell\\\\7\\\\pwsh.exe\" -Command 'Get-ChildItem -Force'", "Get-ChildItem -Force"],
    ["\"C:\\Program Files\\PowerShell\\7\\pwsh.exe\" -Command 'Get-ChildItem'", "Get-ChildItem"],
    ["powershell.exe -NoLogo -NoProfile -c 'Get-Date'", "Get-Date"],
    ["pwsh -NoProfile -Command 'try { [Console]::OutputEncoding=[System.Text.Encoding]::UTF8 } catch {}\nGet-Date'", "Get-Date"],
    ["pwsh -Command '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8\nGet-Date'", "Get-Date"],
    ["pwsh -Command 'try{[System.Console]::OutputEncoding=[System.Text.UTF8Encoding]::new()}catch{}\nGet-Date'", "Get-Date"],
    ["powershell -Command '  TRY { [console]::outputencoding=[Text.Encoding]::UTF8; } CATCH { }\r\nGet-Date'", "Get-Date"],
    ["pwsh -Command '[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-Date'", "[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-Date"],
    ["bash -c '[Console]::OutputEncoding=x\nls'", "[Console]::OutputEncoding=x\nls"],
    ["pwsh -Command \"Get-Content 'a b' | % { \"'$_ }'", "Get-Content 'a b' | % { $_ }"],
    ["cmd.exe /d /s /c 'dir /b'", "dir /b"],
    ["CMD /C 'echo hi'", "echo hi"],
    ["/bin/bash -lc 'ls -la'", "ls -la"],
    ["zsh -c \"echo \\\"\\$HOME\\\" \\\\ \\x\"", "echo \"$HOME\" \\ \\x"],
    ["sh\t-c\techo\\ hi", "echo hi"],
    ["bash -c ls\\", "ls\\"],
    [`pwsh -Command '[Console]::OutputEncoding =${" ".repeat(700)}{'`, `[Console]::OutputEncoding =${" ".repeat(700)}{`]
  ])("reads %j as the engine does", (command, script) => {
    expect(ShellCall.scriptOf(command)).toBe(script);
  });

  it.each([
    "npm test",
    "ls -la /tmp",
    "  ",
    "bash -x ls",
    "bash -lc ls extra",
    "bash -c ''",
    "bash -lc 'ls",
    "bash -lc \"ls\\",
    "pwsh -File x.ps1",
    "pwsh -File x.ps1 -Command 'Get-Date'",
    "pwsh -NoProfile -Command",
    "pwsh -c 'try { [Console]::OutputEncoding=[System.Text.Encoding]::UTF8 } catch {}\n'",
    "cmd /x dir",
    "cmd /c echo hi"
  ])("leaves %j, which the engine takes for no shell, as it is", command => {
    expect(ShellCall.scriptOf(command)).toBe(command);
  });
});
