/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from "node:path";

import "@noldova/context.core";
import { type Locator, type Page, expect } from "playwright/test";

import { ChatDocks } from "./chat-docks.ts";
import { PowershellCommands } from "./powershell-commands.ts";
import { StopFailure } from "./stop-failure.ts";
import { TeamRunApp } from "./teamrun-app.fixture.ts";
import { TerminalScreen } from "./terminal-screen.ts";

export class RunningCommand {
  private static readonly BEATS_TO_WAIT: number = 5;
  private static readonly NODE_PROGRAM: string = [
    "const { renameSync, writeFileSync } = require(\"node:fs\")", "const [program, file] = process.argv.slice(1)", "let beat = 0",
    "const step = () => { writeFileSync(`${file}.tmp`, String(++beat)); renameSync(`${file}.tmp`, file) }",
    "writeFileSync(program, String(process.pid))", "step()", "setInterval(step, 200)"
  ].join("; ");
  private static readonly SHELL_IN_LOG: RegExp = /"shell":"([^"]+)"/u;
  private static readonly WINDOWS_SHELL_NAMES: Readonly<Record<string, string>> = {
    pwsh: "PowerShell", powershell: "Windows PowerShell", cmd: "Command Prompt", "git-bash": "Git Bash"
  };

  public readonly page: Page;
  public readonly shell: number;
  public readonly program: number;
  public readonly beat: string;
  public readonly tab: Locator;
  public readonly name: string;

  public constructor(page: Page, shell: number, program: number, beat: string, tab: Locator, name: string) {
    this.page = page;
    this.shell = shell;
    this.program = program;
    this.beat = beat;
    this.tab = tab;
    this.name = name;
  }

  public static beatFileOf(app: TeamRunApp): string {
    return path.join(app.work, "program.beat");
  }

  public static commandOf(shellFile: string, programFile: string, beatFile: string): string {
    return process.platform === "win32" ? RunningCommand.powerShellCommandOf(shellFile, programFile, beatFile)
      : RunningCommand.shCommandOf(shellFile, programFile, beatFile);
  }

  public static shellNameIn(log: string): string {
    const match = RunningCommand.SHELL_IN_LOG.exec(log);
    const id = Object.isNull(match) ? undefined : match[1];
    if (Object.isUndefined(id))
      throw new Error("The Codex double's log names no shell.");
    return process.platform === "win32" ? RunningCommand.WINDOWS_SHELL_NAMES[id] ?? id : id;
  }

  public static async topOfAsync(locator: Locator): Promise<number> {
    const box = await locator.boundingBox();
    if (Object.isNull(box))
      throw new Error(`${String(locator)} isn't shown.`);
    return box.y;
  }

  public static async runAsync(app: TeamRunApp): Promise<RunningCommand> {
    const shellFile = app.pidFile("shell");
    const programFile = app.pidFile("program");
    const beat = RunningCommand.beatFileOf(app);
    const page = await ChatDocks.sendCommandAsync(app, RunningCommand.commandOf(shellFile, programFile, beat));
    await expect.poll(() => TeamRunApp.readPid(programFile), TeamRunApp.pollOf(30_000)).not.toBeNull();
    await RunningCommand.beatOfAsync(beat);
    const tab = ChatDocks.terminalTabsOf(page).first();
    await expect(tab).toBeVisible({ timeout: 30_000 });
    const name = await tab.getAttribute("aria-label");
    if (Object.isNull(name) || name === "")
      throw new Error("The terminal's tab has no name.");
    const named = page.getByRole("tab", { name, exact: true });
    const running = new RunningCommand(page, ChatDocks.pidOf(shellFile), ChatDocks.pidOf(programFile), beat, named, name);
    expect([TeamRunApp.isRunning(running.shell), TeamRunApp.isRunning(running.program)]).toEqual([true, true]);
    return running;
  }

  public static async closeTabAsync(tab: Locator, name: string): Promise<void> {
    await tab.hover();
    await tab.getByRole("button", { name: `Close ${name}`, exact: true }).click();
  }

  public static async expectBeatingAsync(file: string): Promise<void> {
    const beat = await RunningCommand.beatOfAsync(file);
    await expect.poll(() => TeamRunApp.readPid(file), TeamRunApp.pollOf(30_000)).toBeGreaterThan(beat + RunningCommand.BEATS_TO_WAIT);
  }

  public async focusTerminalAsync(): Promise<void> {
    await this.tab.click();
    await expect(this.tab).toHaveAttribute("aria-selected", "true");
    await this.page.locator("nol-terminal-pane .xterm-screen").click();
    await expect(this.page.locator("nol-terminal-pane .xterm-helper-textarea")).toBeFocused();
  }

  public async stopProgramAsync(): Promise<void> {
    await this.page.keyboard.press("Control+C");
    const pressed = TeamRunApp.readPid(this.beat);
    try {
      await expect.poll(() => TeamRunApp.isRunning(this.program), TeamRunApp.pollOf(30_000)).toBe(false);
    }
    catch (error: unknown) {
      throw StopFailure.of(error, () => {
        const ended = TeamRunApp.readPid(this.beat);
        const loop = Object.isNull(ended) || Object.isNull(pressed) ? "had a beat that couldn't be read" : ended > pressed ? "kept beating" : "stopped beating";
        const groups = StopFailure.groupsOf([this.shell, this.program]);
        return `The program ${loop}: its beat was ${pressed} after Control+C and ${ended} when the wait ended.\n${groups}`;
      });
    }
  }

  public async expectShellAnswersAsync(app: TeamRunApp): Promise<void> {
    const file = app.pidFile("alive");
    const rows = this.page.locator("nol-terminal-pane .xterm-rows");
    await TerminalScreen.enterAsync(this.page, rows, ChatDocks.writePidOf(file));
    try {
      await expect.poll(() => TeamRunApp.readPid(file), TeamRunApp.pollOf(30_000)).toBe(this.shell);
    }
    catch (error: unknown) {
      const screen = await rows.innerText().catch((reason: unknown) => `unread: ${String(reason)}`);
      throw new Error(`${error instanceof Error ? error.message : String(error)}\nThe terminal shows:\n${screen}`, { cause: error });
    }
  }

  private static async beatOfAsync(file: string): Promise<number> {
    let beat = Number.NaN;
    await expect(() => {
      const read = TeamRunApp.readPid(file);
      if (Object.isNull(read))
        throw new Error(`${file} holds no beat.`);
      beat = read;
    }).toPass(TeamRunApp.pollOf(30_000));
    return beat;
  }

  private static shCommandOf(shellFile: string, programFile: string, beatFile: string): string {
    return `echo e2e-ran; echo $$ > ${shellFile}; '${process.execPath}' -e '${RunningCommand.NODE_PROGRAM}' ${programFile} ${beatFile}`;
  }

  private static powerShellCommandOf(shellFile: string, programFile: string, beatFile: string): string {
    return [PowershellCommands.say("e2e-ran"), PowershellCommands.write(shellFile, "$PID"),
      `powershell -NoProfile -EncodedCommand ${RunningCommand.powerShellProgramOf(programFile, beatFile)}`].join("; ");
  }

  private static powerShellProgramOf(programFile: string, beatFile: string): string {
    const step = [PowershellCommands.write(`${beatFile}.tmp`, "$i"), PowershellCommands.move(`${beatFile}.tmp`, beatFile), PowershellCommands.pause(200)]
      .join("; ");
    const loop = `while ($true) { $i++; ${step} }`;
    return Buffer.from([PowershellCommands.write(programFile, "$PID"), "$i = 0", loop].join("; "), "utf16le").toString("base64");
  }
}
