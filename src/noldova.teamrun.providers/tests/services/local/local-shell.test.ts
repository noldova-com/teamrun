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
  @TestData("[IO.File]::Exists('param (')")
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
  @TestData("begin { 1 } end { 2 }")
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

    for (const program of LocalShellTests.programs()) {
      const run = (command: string): Promise<readonly string[]> => LocalShellTests.runAsync(program, command, directory.path,
        { PSModulePath: directory.path, PSExecutionPolicyPreference: "Bypass" });
      const [before, own, person, homes] = await Promise.all([run("Write-Output own"), run(`${LocalShell.modules}Write-Output own`), run(`${LocalShell.modules}Get-Person`),
        run(`${LocalShell.modules}(Get-Module Microsoft.PowerShell.*).Path | ForEach-Object { $_.StartsWith($PSHOME, 'OrdinalIgnoreCase') }`)]);

      Assert.areEqual(JSON.stringify([program === LocalShellTests.WINDOWS_POWERSHELL ? "replaced" : "own", "own", "found", "True True"]),
        JSON.stringify([before, own, person, homes].map(t => String(t[0]).trim().replaceAll(/\s+/gu, " "))), program);
    }
  }

  @TestMethod
  @TestData("$?; $Error.Count; @'\nkept text\n'@\nZz-Missing\n& ./script.ps1\n$Error.Count\nexit 3")
  @TestData("# A note\necho made\ncmd /c exit 5")
  public async runsACommandAsBeforeAlsoWhereThePolicyRefusesScriptsAsync(command: string): Promise<void> {
    using directory = new TemporaryDirectory();
    writeFileSync(directory.resolve("script.ps1"), "'script ran'");

    for (const program of LocalShellTests.programs())
      for (const policy of [LocalShellTests.RESTRICTED, "Bypass"]) {
        const run = (line: string): Promise<readonly string[]> => LocalShellTests.runAsync(program, line, directory.path,
          { PSModulePath: directory.path, PSExecutionPolicyPreference: policy });
        const [before, after] = await Promise.all([run(command), run(LocalShell.modules + command)]);

        Assert.areEqual(JSON.stringify(before), JSON.stringify(after), `${program} ${policy}`);
        if (command.includes("script"))
          Assert.areEqual(policy !== LocalShellTests.RESTRICTED, String(after[0]).includes("script ran"), `${program} ${policy}`);
      }
  }

  @TestMethod
  @TestData("FullLanguage")
  @TestData("ConstrainedLanguage")
  public async runsACommandAsBeforeWhenItsModulesCantLoadAsync(language: string): Promise<void> {
    using directory = new TemporaryDirectory();
    for (const name of ["Utility", "Management"])
      LocalShellTests.addModule(directory, join("Modules", `Microsoft.PowerShell.${name}`), "Get-Nothing", "nothing");
    const modules = LocalShell.modules.replace("$PSHOME", `'${directory.path}'`);
    const locked = `$ExecutionContext.SessionState.LanguageMode = '${language}'; `;
    const command = "$?; $Error.Count; echo made\n[IO.File]::Exists('a')\nZz-Missing\n$Error.Count\n[string]$ExecutionContext.SessionState.LanguageMode\nexit 3";

    for (const program of LocalShellTests.programs()) {
      const run = (line: string): Promise<readonly string[]> => LocalShellTests.runAsync(program, locked + line, directory.path,
        { PSModulePath: directory.path, PSExecutionPolicyPreference: LocalShellTests.RESTRICTED });
      const [refused, before, after] = await Promise.all([
        run(`Import-Module '${directory.resolve("Modules", "Microsoft.PowerShell.Utility")}'`), run(command), run(modules + command)
      ]);

      Assert.isTrue(String(refused[1]).replaceAll(/\s+/gu, " ").includes("scripts is disabled"), String(refused[1]));
      Assert.areEqual(JSON.stringify(before), JSON.stringify(after), `${program} ${language}`);
      Assert.isTrue(String(after[0]).trimEnd().endsWith(language), String(after[0]));
    }
  }

  private static programs(): readonly string[] {
    if (process.platform !== "win32")
      return [];
    const newer = String(process.env["PATH"]).split(";").map(t => join(t, "pwsh.exe")).find(t => existsSync(t));
    return [LocalShellTests.WINDOWS_POWERSHELL, ...Object.isUndefined(newer) ? [] : [newer]];
  }

  private static async runAsync(program: string, command: string, folder: string, environment: NodeJS.ProcessEnv): Promise<readonly string[]> {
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
