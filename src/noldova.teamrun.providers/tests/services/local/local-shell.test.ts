/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawn } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { text } from "node:stream/consumers";

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";

import { LocalShell } from "../../../src/services/local/local-shell.js";
import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";

@TestClass
export class LocalShellTests {
  private static readonly RESTRICTED: string = "Restricted";
  private static readonly WINDOWS_POWERSHELL: string = "powershell.exe";

  @TestMethod
  @TestData("echo made")
  @TestData("# A note\necho made")
  @TestData("$text = @'\nusing it\n'@\n$text")
  @TestData("processes")
  @TestData("[IO.File]::Exists('a')")
  @TestData("param = 1")
  @TestData("end")
  @TestData("# Only a note")
  @TestData("<# An open note")
  @TestData(`${"<# a # note ##> ".repeat(100)}echo made`)
  @TestData("")
  public loadsPowerShellsOwnModulesOnTheFirstLineOfACommand(command: string): void {
    const started = LocalShell.commandOf(command, "win32");

    Assert.areEqual(LocalShellTests.WINDOWS_POWERSHELL, started.executable);
    Assert.areEqual(JSON.stringify([...LocalShell.powershellArguments, LocalShell.modules + command]), JSON.stringify(started.arguments));
    Assert.isFalse(LocalShell.modules.includes("\n"));
  }

  @TestMethod
  @TestData("using namespace System.IO\n[File]::Exists('a')")
  @TestData("param($name) $name")
  @TestData("[CmdletBinding()] param ([string]$name)\n$name")
  @TestData("[OutputType([string])] param($name) $name")
  @TestData("[CmdletBinding()] <# A note #> param ([string]$name)\n$name")
  @TestData("param <# A note #> # Another\n ($name) $name")
  @TestData("begin { 1 } end { 2 }")
  @TestData("begin # A note\n{ 1 }")
  @TestData("`\nparam($name) $name")
  @TestData("\n# A note\r\n<# More\n#> Using module Az")
  public leavesACommandWhoseStartMustComeFirstAsItIs(command: string): void {
    Assert.areEqual(command, LocalShell.commandOf(command, "win32").arguments.at(-1));
  }

  @TestMethod
  public givesAPosixShellTheCommandAsItIs(): void {
    const started = LocalShell.commandOf("echo made", "linux");

    Assert.areEqual(JSON.stringify(["/bin/sh", "-c", "echo made"]), JSON.stringify([started.executable, ...started.arguments]));
  }

  @TestMethod
  public async answersFromPowerShellsOwnModulesWithoutLookingThroughTheOthersAsync(): Promise<void> {
    using directory = new TemporaryDirectory();
    LocalShellTests.addModule(directory, "Replacing", "Write-Output", "replaced");
    LocalShellTests.addModule(directory, "Person", "Get-Person", "found");
    const homes = "Get-Module Microsoft.PowerShell.* | Sort-Object Name | ForEach-Object { $_.Name.Substring(21); $_.Path.StartsWith($PSHOME, 'OrdinalIgnoreCase') }";

    await LocalShellTests.eachProgramAsync(async program => {
      const [before, after, restricted] = await Promise.all([
        LocalShellTests.runAsync(program, "Write-Output own", directory.path, "Bypass"),
        LocalShellTests.runAsync(program, `${LocalShell.modules}Write-Output own; Get-Person`, directory.path, "Bypass"),
        LocalShellTests.runAsync(program, `${LocalShell.modules}Zz-Missing; ${homes}`, directory.path, LocalShellTests.RESTRICTED)
      ]);

      Assert.areEqual(program === LocalShellTests.WINDOWS_POWERSHELL ? "replaced" : "own", String(before[0]).trim(), program);
      Assert.areEqual("own found", String(after[0]).trim().replaceAll(/\s+/gu, " "), program);
      Assert.areEqual("Management True Utility True", String(restricted[0]).trim().replaceAll(/\s+/gu, " "), program);
      Assert.isTrue(String(restricted[1]).includes("Zz-Missing"), String(restricted[1]));
      if (program === LocalShellTests.WINDOWS_POWERSHELL)
        Assert.isFalse(String(restricted[1]).includes("Error.Clear"), String(restricted[1]));
    });
  }

  @TestMethod
  public async givesLettersOfAnyLanguageAsUtf8Async(): Promise<void> {
    using directory = new TemporaryDirectory();
    writeFileSync(directory.resolve("grüße я.txt"), String.empty);
    const older = "[Console]::OutputEncoding = [Text.Encoding]::ASCII; ";
    const command = "(Get-ChildItem).Name; cmd /c dir /b\nZz-Missingя";

    await LocalShellTests.eachProgramAsync(async program => {
      const [before, after] = await Promise.all([older + command, older + LocalShell.modules + command]
        .map(t => LocalShellTests.runAsync(program, t, directory.path, LocalShellTests.RESTRICTED)));

      Assert.isFalse(String(before?.[0]).includes("grüße"), String(before?.[0]));
      Assert.areEqual(JSON.stringify(["grüße я.txt", "grüße я.txt"]), JSON.stringify(String(after?.[0]).trim().split(/\r?\n/u)), program);
      Assert.isTrue(String(after?.[1]).includes("Zz-Missingя"), String(after?.[1]));
    });
  }

  @TestMethod
  @TestData("$?; $Error.Count; @'\nkept text\n'@\nZz-Missing\n& ./script.ps1\n$Error.Count\nexit 3")
  @TestData("# A note\necho made\ncmd /c exit 5")
  public async runsACommandAsBeforeAlsoWhereThePolicyRefusesScriptsAsync(command: string): Promise<void> {
    using directory = new TemporaryDirectory();
    writeFileSync(directory.resolve("script.ps1"), "'script ran'");

    await LocalShellTests.eachProgramAsync(async program => {
      const [before, after] = await Promise.all([command, LocalShell.modules + command]
        .map(t => LocalShellTests.runAsync(program, t, directory.path, LocalShellTests.RESTRICTED)));

      Assert.areEqual(JSON.stringify(before), JSON.stringify(after), program);
      Assert.isFalse(String(after?.[0]).includes("script ran"), program);
    });
  }

  @TestMethod
  @TestData("FullLanguage")
  @TestData("ConstrainedLanguage")
  public async runsACommandAsBeforeWhenItsModulesCantLoadAsync(language: string): Promise<void> {
    using directory = new TemporaryDirectory();
    for (const name of ["Utility", "Management"])
      LocalShellTests.addModule(directory, join("Modules", `Microsoft.PowerShell.${name}`), "Get-Nothing", "nothing");
    const modules = LocalShell.modules.replace("$PSHOME", `'${directory.path}'`);
    const locked = `[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false); $ExecutionContext.SessionState.LanguageMode = '${language}'; `;
    const command = "$?; $Error.Count; echo made\n[IO.File]::Exists('a')\nZz-Missing\n$Error.Count\n[string]$ExecutionContext.SessionState.LanguageMode\n"
      + `Import-Module '${directory.resolve("Modules", "Microsoft.PowerShell.Utility")}'\nexit 3`;

    await LocalShellTests.eachProgramAsync(async program => {
      const [before, after] = await Promise.all([command, modules + command]
        .map(t => LocalShellTests.runAsync(program, locked + t, directory.path, LocalShellTests.RESTRICTED)));

      Assert.areEqual(JSON.stringify(before), JSON.stringify(after), `${program} ${language}`);
      Assert.isTrue(String(after?.[0]).trimEnd().endsWith(language), String(after?.[0]));
      Assert.isTrue(String(after?.[1]).replaceAll(/\s+/gu, " ").includes("scripts is disabled"), String(after?.[1]));
    });
  }

  private static async eachProgramAsync(checkAsync: (program: string) => Promise<void>): Promise<void> {
    const checks = LocalShellTests.programs().map(checkAsync);
    await Promise.allSettled(checks);
    await Promise.all(checks);
  }

  private static programs(): readonly string[] {
    if (process.platform !== "win32")
      return [];
    const newer = String(process.env["PATH"]).split(";").map(t => join(t, "pwsh.exe")).find(t => existsSync(t));
    return [LocalShellTests.WINDOWS_POWERSHELL, ...Object.isUndefined(newer) ? [] : [newer]];
  }

  private static async runAsync(program: string, command: string, folder: string, policy: string): Promise<readonly string[]> {
    const environment: NodeJS.ProcessEnv = { PSModulePath: folder, PSExecutionPolicyPreference: policy };
    const kept = Object.entries(process.env).filter(([name]) => !Object.keys(environment).some(t => t.toLowerCase() === name.toLowerCase()));
    const shell = spawn(program, [...LocalShell.powershellArguments, command], { cwd: folder, env: { ...Object.fromEntries(kept), ...environment }, windowsHide: true });
    const ended = new Promise<number | null>((resolve, reject) => shell.once("error", reject).once("close", resolve));
    shell.stdin.end();
    return (await Promise.all([text(shell.stdout), text(shell.stderr), ended])).map(t => String(t));
  }

  private static addModule(directory: TemporaryDirectory, folder: string, command: string, answer: string): void {
    const name = basename(folder);
    mkdirSync(directory.resolve(folder), { recursive: true });
    writeFileSync(directory.resolve(folder, `${name}.psm1`), `function ${command} { '${answer}' }`);
    writeFileSync(directory.resolve(folder, `${name}.psd1`), `@{ RootModule = '${name}.psm1'; ModuleVersion = '1.0.0'; FunctionsToExport = @('${command}') }`);
  }
}
