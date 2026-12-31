/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import "@noldova/context.core";
import { DataDirectory, RuntimeServer, WindowsElevation } from "@noldova/desktop.runtime";
import type { Size, WebContents } from "electron";
import { type ElectronApplication, type Locator, type Page, type TestInfo, _electron, test as base, expect } from "playwright/test";

import type { IDesktopBridge } from "../interfaces/i-desktop-bridge.ts";
import type { ITabRow } from "../interfaces/i-tab-row.ts";
import type { ITeamRunFixtures } from "../interfaces/i-team-run-fixtures.ts";
import type { IWebViewElement } from "../interfaces/i-web-view-element.ts";
import type { IWindowBounds } from "../interfaces/i-window-bounds.ts";
import { BoundedCommand } from "./bounded-command.ts";
import { CodexDouble } from "./codex-double.ts";
import { CodexShim } from "./codex-shim.ts";
import { CrashDump } from "./crash-dump.ts";
import { DrawnFrames } from "./drawn-frames.ts";
import { HangingStart } from "./hanging-start.ts";
import { HiddenPage } from "./hidden-page.ts";
import type { HolderListing } from "./holder-listing.ts";
import { LaunchedApps } from "./launched-apps.ts";
import { MachineState } from "./machine-state.ts";
import { PointerPlace } from "./pointer-place.ts";
import { PollTiming } from "./poll-timing.ts";
import { ProcessControl } from "./process-control.ts";
import { ProcessStatus } from "./process-status.ts";
import type { SavedWork } from "./saved-work.ts";
import { StartedProcess } from "./started-process.ts";
import { StartedTests } from "./started-tests.ts";
import { WindowSize } from "./window-size.ts";
import { WindowsProcesses } from "./windows-processes.ts";

declare global {
  interface Window {
    readonly desktop: IDesktopBridge;
  }

  var pageViewHistory: string[] | undefined;
}

export class TeamRunApp {
  public static readonly RUNTIME_TIMEOUT: number = 30_000;
  private static readonly POLL_INTERVALS: readonly number[] = [50, 100, 250];
  private static readonly POLL_TIMEOUT: number = 5_000;
  private static readonly SETTINGS_PAGES: string = "Settings pages";
  private static readonly SETTINGS_PAGE_TIMEOUT: number = 30_000;
  private static readonly SETTINGS_PAGE_TRY: number = 5_000;
  private static readonly LAST_TEXT_SETTING: string = "teamrun.showLastTextOnly";
  private static readonly LAST_TEXT_SWITCH: RegExp = /^Shows one answer under each name/u;
  private static readonly ROOT: string = path.resolve(import.meta.dirname, "..", "..", "..", "..", "..");
  private static readonly APP_ROOT: string = path.join(TeamRunApp.ROOT, "app");
  private static readonly MAIN: string = path.join(TeamRunApp.APP_ROOT, "node_modules", "@noldova", "desktop.electron", "main.js");
  private static readonly CLI: string = path.join(TeamRunApp.APP_ROOT, "node_modules", "@noldova", "desktop.cli", "services", "cli-entry.js");
  private static readonly DOUBLE: string = path.join(import.meta.dirname, "codex-double.ts");
  private static readonly REGISTRY_DOUBLE: string = path.join(import.meta.dirname, "acp-registry-double.ts");
  private static readonly CRASH_RECORDER: string = path.join(import.meta.dirname, "crash-recorder.ts");
  private static readonly CRASH_FOLDER_VARIABLE: string = "TEAMRUN_CRASH_FOLDER";
  private static readonly REGISTRY_LOG_VARIABLE: string = "TEAMRUN_ACP_REGISTRY_DOUBLE_LOG";
  private static readonly REFUSED_PREFIX: string = "refused ";
  private static readonly WORK_PREFIX: string = "tre-";
  private static readonly WORK_UNIQUE_PART: string = "XXXXXX";
  private static readonly DATA_FOLDER: string = "data";
  private static readonly SHORT_ROOT: string = "/tmp";
  private static readonly QUIT_TIMEOUT: number = 90_000;
  private static readonly QUIT_WAIT_SECONDS: number = 30;
  private static readonly QUIT_ARGUMENTS: readonly string[] = ["quit", "--json", "--timeout", String(TeamRunApp.QUIT_WAIT_SECONDS)];
  private static readonly QUIT_QUESTION_TIMEOUT: number = TeamRunApp.QUIT_WAIT_SECONDS * 1_000;
  private static readonly QUIT_QUESTION: string = "Work is still running";
  private static readonly STOP_AND_QUIT: string = "Stop the work and quit";
  private static readonly CLOSE_TIMEOUT: number = 30_000;
  private static readonly EXIT_TIMEOUT: number = 60_000;
  private static readonly OUTPUT_TIMEOUT: number = 200;
  // The page Noldova Desktop keeps ready on macOS to cover a page's way into and out of full screen.
  private static readonly FULL_SCREEN_COVER: string = "data:text/html,<body style='background:%23000'>";
  private static readonly SNAPSHOT_TIMEOUT: number = 10_000;
  private static readonly STORED_TIMEOUT: number = 30_000;
  private static readonly TRACE_FILE: string = "trace.zip";
  private static readonly PID_SUFFIX: string = ".pid";
  private static readonly REMOVE_RETRIES: number = 5;
  private static readonly REMOVE_RETRY_DELAY: number = 200;
  private static readonly LAUNCH_ARGUMENTS: readonly string[] = ["--disable-gpu", "--disable-software-rasterizer", "--host-resolver-rules=MAP *.test 127.0.0.1",
    "--disable-features=TcpPortRandomizationWin"];
  private static readonly LINUX_ARGUMENTS: readonly string[] = ["--password-store=gnome-libsecret", "--open-sites-without-sandbox"];
  private static readonly MAC_MOCK_KEYCHAIN: string = "--use-mock-keychain";
  private static readonly SHOW_ALL_TABS: string = "Show all tabs";
  private static readonly OVERFLOW_MENU: string = ".nol-tab-group-overflow-menu";
  private static readonly TAB_TIMEOUT: number = 60_000;
  private static readonly TAB_STEP_TIMEOUT: number = 1_000;
  private static readonly SUBPIXEL_PX: number = 0.5;
  private static readonly DESKTOP_DEFAULT_WIDTH: number = 1280;
  private static readonly DESKTOP_DEFAULT_HEIGHT: number = 800;
  private static readonly LINUX_ROUNDED_SCALE: number = 1.5;
  private static readonly LINUX_ROUNDED_WIDTH: number = 1282;
  private static readonly PROCESSES: string = "/proc";
  private static readonly RUNTIME_ENTRY: string = "/desktop.runtime/services/runtime-entry.js";
  private static readonly DATA_ARGUMENT: string = "--data-dir";
  private static readonly SHELL_DATABASE: string = "desktop.sqlite";
  private static readonly MODULE_DATABASE: string = path.join("modules", "teamrun", "teamrun.sqlite");
  private static readonly DATABASE_TIMEOUT: number = 5_000;
  private static readonly ZOMBIE: string = "Z";
  private static readonly MAC_PROCESS_STATUS: string = "/bin/ps";
  private static readonly MAC_STATUS_ARGUMENTS: readonly string[] = ["-axww", "-o", "pid=,ppid=,pgid=,stat=,lstart=,ucomm="];
  private static readonly MAC_COMMAND_ARGUMENTS: readonly string[] = ["-axww", "-o", "pid=,args="];
  private static readonly MAC_STATUS_LINE: RegExp = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\S+)\s+([A-Z][a-z]{2} [A-Z][a-z]{2} +\d{1,2} \d{2}:\d{2}:\d{2} \d{4})\s+(.*?)\s*$/;
  private static readonly MAC_COMMAND_LINE: RegExp = /^\s*(\d+) (.*)$/;
  private static readonly HOLDERS_TIMEOUT: number = 60_000;
  private static readonly UNWRITTEN_CODES: readonly string[] = ["ENOENT", "EBUSY", "EPERM"];
  private static readonly UNREAD_LOG_CODES: readonly string[] = ["ENOENT", "EISDIR"];
  private static readonly PROCESSES_BUFFER: number = 64 * 1024 * 1024;
  private static readonly ELEVATED_SUFFIX: string = "-elevated";
  private static readonly PAGE_ADDRESS: string = "^http://127\\.0\\.0\\.1:\\d+/pages/";
  private static readonly PAGE_STOP: string = "setTimeout(() => { for (;;) {} }); true";

  public readonly work: string;
  public readonly home: string;
  private readonly data: string;
  private readonly appData: string;
  private readonly device: string;
  private readonly bin: string;
  private readonly failures: string[] = [];
  private readonly output: string[] = [];
  private readonly console: string[] = [];
  private readonly isTraced: boolean;
  private readonly runtimeLimit: number;
  private hasExited: boolean = false;
  private isTracing: boolean = false;
  private application: ElectronApplication | null = null;
  private child: ChildProcess | null = null;
  private window: Page | null = null;
  private reached: readonly string[] = [];
  private fault: string | null = null;
  private recorded: readonly string[] = [];
  private isRecordingPageViews: boolean = false;
  private left: readonly string[] = [];
  private ended: HolderListing | null = null;

  public constructor(isTraced: boolean = false, runtimeLimit: number = TeamRunApp.RUNTIME_TIMEOUT, saved: SavedWork | null = null) {
    this.isTraced = isTraced;
    this.runtimeLimit = runtimeLimit;
    this.work = saved?.restore()
      ?? TeamRunApp.makeWork(TeamRunApp.workRootOf(process.platform, tmpdir()), work => TeamRunApp.prepareWork(process.platform, work));
    this.home = path.join(this.work, "home");
    this.data = path.join(this.work, TeamRunApp.DATA_FOLDER);
    this.appData = (WindowsElevation.create()?.isElevated() ?? false) ? `${this.data}${TeamRunApp.ELEVATED_SUFFIX}` : this.data;
    this.device = path.join(this.work, "device");
    this.bin = path.join(this.work, "bin");
  }

  public get electronApp(): ElectronApplication {
    if (Object.isNull(this.application))
      throw new Error("The app has not started.");
    return this.application;
  }

  public get page(): Page {
    if (Object.isNull(this.window))
      throw new Error("The app has not started.");
    return this.window;
  }

  public get composer(): Locator {
    return this.page.getByRole("combobox", { name: "Message", exact: true });
  }

  public get codexLog(): string {
    return path.join(this.work, "codex.log");
  }

  public get registryLog(): string {
    return path.join(this.work, "acp-registry.log");
  }

  public get liveRegistryRequests(): readonly string[] {
    return this.reached;
  }

  public get leftPrograms(): readonly string[] {
    return this.left;
  }

  public get closeFault(): string | null {
    return this.fault;
  }

  public get crashes(): readonly string[] {
    return this.recorded;
  }

  private get crashFolder(): string {
    return path.join(this.work, "crashes");
  }

  public get dataFolder(): string {
    return this.appData;
  }

  public get unexpectedFailures(): readonly string[] {
    return this.failures;
  }

  public static pollOf(timeout: number = TeamRunApp.POLL_TIMEOUT): PollTiming {
    return new PollTiming(timeout, TeamRunApp.POLL_INTERVALS);
  }

  public static tabOf(page: Page, name: string): Locator {
    return page.getByRole("tab", { name, exact: true, includeHidden: true });
  }

  public static groupOf(page: Page, name: string): Locator {
    return page.locator("nol-tab-group").filter({ has: TeamRunApp.tabOf(page, name) });
  }

  public static async selectTabAsync(page: Page, name: string, item: string = name, timeout: number = TeamRunApp.TAB_TIMEOUT): Promise<void> {
    const tab = TeamRunApp.tabOf(page, name);
    if (await tab.isVisible()) {
      await tab.click({ timeout });
      return;
    }
    await TeamRunApp.groupOf(page, name).getByRole("button", { name: TeamRunApp.SHOW_ALL_TABS, exact: true }).click({ timeout });
    await page.locator(TeamRunApp.OVERFLOW_MENU).getByRole("menuitem", { name: item, exact: true }).click({ timeout });
  }

  public static async showTabAsync(page: Page, name: string, item: string = name): Promise<void> {
    const tab = TeamRunApp.tabOf(page, name);
    const menu = page.locator(TeamRunApp.OVERFLOW_MENU);
    await expect(async () => {
      if (await menu.isVisible())
        await page.keyboard.press("Escape");
      await TeamRunApp.selectTabAsync(page, name, item, TeamRunApp.TAB_STEP_TIMEOUT);
      await expect(tab).toHaveAttribute("aria-selected", "true", { timeout: TeamRunApp.TAB_STEP_TIMEOUT });
      await expect(tab).toBeVisible({ timeout: TeamRunApp.TAB_STEP_TIMEOUT });
    }, `${name}'s tab shows`).toPass({ timeout: TeamRunApp.TAB_TIMEOUT });
  }

  public static async listTabsAsync(page: Page, name: string): Promise<readonly string[]> {
    return await TeamRunApp.groupOf(page, name).locator("nol-tab").evaluateAll(tabs => tabs.map(t => t.getAttribute("aria-label") ?? ""));
  }

  public static async expectWholeTabAsync(page: Page, name: string): Promise<void> {
    const group = TeamRunApp.groupOf(page, name);
    const tab = TeamRunApp.tabOf(page, name);
    await expect(async () => {
      const row = await group.locator(".nol-tab-group-scroller").evaluate((scroller): ITabRow => {
        const box = scroller.getBoundingClientRect();
        const buttons = scroller.querySelector(":scope > .nol-tab-group-actions")?.getBoundingClientRect();
        return {
          start: box.left, end: Object.isUndefined(buttons) || buttons.width === 0 ? box.right : buttons.left, right: box.right,
          scrollLeft: scroller.scrollLeft, scrollWidth: scroller.scrollWidth, clientWidth: scroller.clientWidth
        };
      });
      const box = await tab.boundingBox();
      if (Object.isNull(box))
        throw new Error(`${name}'s tab shows no box.`);
      expect(box.x >= row.start - TeamRunApp.SUBPIXEL_PX && box.x + box.width <= row.end + TeamRunApp.SUBPIXEL_PX, `${name}'s tab shows whole in its row, before the row's buttons: the tab spans ${String(box.x)} to ${
        String(box.x + box.width)} px; the row starts at ${String(row.start)} px, its buttons at ${String(row.end)} px, and it ends at ${String(row.right)} px, scrolled ${
        String(row.scrollLeft)} of ${String(row.scrollWidth - row.clientWidth)} px`).toBe(true);
    }).toPass({ timeout: TeamRunApp.TAB_TIMEOUT });
  }

  public static async openMenuAsync(page: Page, title: string, place: string): Promise<Locator> {
    await page.locator("nol-menu-bar").getByRole("menuitem", { name: title, exact: true }).click({ timeout: TeamRunApp.TAB_TIMEOUT });
    const menu = page.locator(`.cdk-overlay-container nol-menu[data-place="${place}"]`);
    await expect(menu).toBeVisible();
    return menu;
  }

  public static async chooseSettingsPageAsync(page: Page, title: string): Promise<void> {
    const settings = page.locator("nol-settings");
    const select = settings.locator(".nol-settings-page-select").getByRole("button");
    const item = settings.locator(".nol-settings-pages").getByRole("treeitem", { name: title, exact: true, includeHidden: true });
    const list = page.getByRole("listbox", { name: TeamRunApp.SETTINGS_PAGES });
    await expect(async () => {
      if (await item.isVisible())
        await item.click({ timeout: TeamRunApp.SETTINGS_PAGE_TRY });
      else {
        if (!await list.isVisible())
          await select.click({ timeout: TeamRunApp.SETTINGS_PAGE_TRY });
        await list.getByRole("option", { name: title, exact: true }).click({ timeout: TeamRunApp.SETTINGS_PAGE_TRY });
      }
      await expect(item).toHaveAttribute("aria-selected", "true", { timeout: TeamRunApp.SETTINGS_PAGE_TRY });
    }).toPass({ timeout: TeamRunApp.SETTINGS_PAGE_TIMEOUT });
  }

  public static async showEveryTextAsync(page: Page): Promise<void> {
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.getByRole("searchbox", { name: "Search settings", exact: true }).fill(TeamRunApp.LAST_TEXT_SETTING);
    const setting = page.getByRole("checkbox", { name: TeamRunApp.LAST_TEXT_SWITCH });
    await expect(setting).toBeChecked({ timeout: TeamRunApp.SETTINGS_PAGE_TIMEOUT });
    await setting.click();
    await expect(setting).not.toBeChecked({ timeout: TeamRunApp.SETTINGS_PAGE_TIMEOUT });
    const settings = page.getByRole("tab", { name: "Settings", exact: true });
    await settings.hover();
    await settings.getByRole("button", { name: "Close Settings", exact: true }).click();
    await expect(settings).toHaveCount(0);
  }

  public static homeVariablesOf(platform: NodeJS.Platform, home: string): Readonly<Record<string, string>> {
    if (platform !== "win32")
      return { HOME: home };
    return { HOME: home, USERPROFILE: home, APPDATA: path.win32.join(home, "AppData", "Roaming"), LOCALAPPDATA: path.win32.join(home, "AppData", "Local") };
  }

  public static shimsOf(platform: NodeJS.Platform, bin: string): readonly CodexShim[] {
    if (platform === "win32")
      return [new CodexShim(path.win32.join(bin, "codex.cmd"), `@"${process.execPath}" "${TeamRunApp.DOUBLE}" %*\r\n`)];
    return [new CodexShim(path.posix.join(bin, "codex"), `#!/bin/sh\nexec "${process.execPath}" "${TeamRunApp.DOUBLE}" "$@"\n`)];
  }

  public static environmentOf(platform: NodeJS.Platform, inherited: Readonly<Record<string, string | undefined>>, variables: Readonly<Record<string, string>>,
    home: string, bin: string, codexLog: string): Record<string, string> {
    const nameOf = (name: string): string => platform === "win32" ? name.toUpperCase() : name;
    const searchPath = Object.entries(inherited).find(t => nameOf(t[0]) === "PATH")?.[1] ?? "";
    const own: Record<string, string | undefined> = {
      ...variables,
      ...TeamRunApp.homeVariablesOf(platform, home),
      CODEX_HOME: undefined,
      PATH: `${bin}${platform === "win32" ? path.win32.delimiter : path.posix.delimiter}${searchPath}`,
      [CodexDouble.LOG_VARIABLE]: codexLog
    };
    const names = new Set(Object.keys(own).map(t => nameOf(t)));
    const environment: Record<string, string> = {};
    for (const [name, value] of [...Object.entries(inherited).filter(t => !names.has(nameOf(t[0]))), ...Object.entries(own)])
      if (!Object.isUndefined(value))
        environment[name] = value;
    return environment;
  }

  public static longestSocketPath(root: string): string {
    return new DataDirectory(path.join(root, `${TeamRunApp.WORK_PREFIX}${TeamRunApp.WORK_UNIQUE_PART}`, TeamRunApp.DATA_FOLDER)).terminalHostSocket;
  }

  public static workRootOf(platform: NodeJS.Platform, temporary: string): string {
    const isShort = Buffer.byteLength(TeamRunApp.longestSocketPath(temporary)) <= RuntimeServer.maximumSocketPathLength;
    return platform === "win32" || isShort ? temporary : TeamRunApp.SHORT_ROOT;
  }

  public static makeWork(root: string, prepare: (work: string) => void, remove: (work: string) => void = t => TeamRunApp.removeWork(t)): string {
    const work = mkdtempSync(path.join(root, TeamRunApp.WORK_PREFIX));
    try {
      prepare(work);
    }
    catch (error) {
      try {
        remove(work);
      }
      catch {
        throw error;
      }
      throw error;
    }
    return work;
  }

  private static removeWork(work: string): void {
    rmSync(work, { recursive: true, force: true, maxRetries: TeamRunApp.REMOVE_RETRIES, retryDelay: TeamRunApp.REMOVE_RETRY_DELAY });
  }

  private static prepareWork(platform: NodeJS.Platform, work: string): void {
    const home = path.join(work, "home");
    const bin = path.join(work, "bin");
    for (const folder of [...Object.values(TeamRunApp.homeVariablesOf(platform, home)), path.join(home, ".codex"), path.join(work, TeamRunApp.DATA_FOLDER), path.join(work, "device"), bin])
      mkdirSync(folder, { recursive: true });
    writeFileSync(path.join(home, ".codex", "config.toml"), "");
    for (const shim of TeamRunApp.shimsOf(platform, bin)) {
      writeFileSync(shim.file, shim.script);
      chmodSync(shim.file, 0o755);
    }
  }

  public static readPid(file: string): number | null {
    let text: string;
    try {
      text = readFileSync(file, "utf8");
    }
    catch (error) {
      if (TeamRunApp.isUnwritten(error))
        return null;
      throw error;
    }
    const pid = Number.parseInt(text.trim(), 10);
    return Number.isInteger(pid) ? pid : null;
  }

  public static isRunning(pid: number): boolean {
    return ProcessControl.isRunning(pid);
  }

  public static processOf(pid: number): StartedProcess | null {
    const status = TeamRunApp.statusesOf([pid])[0];
    return Object.isUndefined(status) ? null : new StartedProcess(status.pid, status.name, status.start);
  }

  public static isAlive(started: StartedProcess): boolean {
    return TeamRunApp.aliveOf([started]).length > 0;
  }

  public static aliveOf(started: readonly StartedProcess[]): readonly StartedProcess[] {
    const statuses = TeamRunApp.statusesOf(started.map(t => t.pid));
    return started.filter(t => statuses.some(u => u.pid === t.pid && u.start === t.start && u.state !== TeamRunApp.ZOMBIE));
  }

  private static statusesOf(pids: readonly number[] | null): readonly ProcessStatus[] {
    if (process.platform === "win32" || process.platform === "darwin") {
      const listed = process.platform === "win32" ? WindowsProcesses.list() : TeamRunApp.macProcesses();
      return Object.isNull(pids) ? listed : listed.filter(t => pids.includes(t.pid));
    }
    const all = pids ?? readdirSync(TeamRunApp.PROCESSES).filter(t => /^\d+$/.test(t)).map(Number);
    return all.map(t => TeamRunApp.statusOf(t)).filter(t => !Object.isNull(t));
  }

  private static macProcesses(): readonly ProcessStatus[] {
    const commands = new Map<number, string>(TeamRunApp.macList(TeamRunApp.MAC_COMMAND_ARGUMENTS).map(t => TeamRunApp.MAC_COMMAND_LINE.exec(t))
      .filter(t => !Object.isNull(t)).map(t => [Number(t[1]), t[2] ?? ""]));
    return TeamRunApp.macList(TeamRunApp.MAC_STATUS_ARGUMENTS).map(t => TeamRunApp.MAC_STATUS_LINE.exec(t)).filter(t => !Object.isNull(t)).map(t => {
      const pid = Number(t[1]);
      return new ProcessStatus(pid, t[6] ?? "", String(Date.parse(t[5] ?? "") / 1_000), Number(t[2]), Number(t[3]), (t[4] ?? "").charAt(0),
        commands.get(pid) ?? "");
    });
  }

  private static macList(args: readonly string[]): readonly string[] {
    const result = spawnSync(TeamRunApp.MAC_PROCESS_STATUS, args, { encoding: "utf8", env: { ...process.env, LC_ALL: "C" }, timeout: TeamRunApp.HOLDERS_TIMEOUT,
      killSignal: "SIGKILL", maxBuffer: TeamRunApp.PROCESSES_BUFFER });
    if (result.status !== 0)
      throw new Error(`Listing the processes failed with ${result.status}: ${result.error?.message ?? (result.stderr ?? "").trim()}`);
    return result.stdout.split("\n");
  }

  public static isUnwritten(error: unknown): boolean {
    return Object.isObject(error) && !Object.isFunction(error) && "code" in error && TeamRunApp.UNWRITTEN_CODES.includes(String(error.code));
  }

  private static statusOf(pid: number): ProcessStatus | null {
    let stat: string;
    try {
      stat = readFileSync(path.join(TeamRunApp.PROCESSES, String(pid), "stat"), "utf8");
    }
    catch {
      return null;
    }
    const end = stat.lastIndexOf(")");
    const fields = stat.slice(end + 2).split(" ");
    return new ProcessStatus(pid, stat.slice(stat.indexOf("(") + 1, end), fields[19] ?? "", Number(fields[1]), Number(fields[3]), fields[0] ?? "", "");
  }

  public static stopAlive(started: readonly StartedProcess[]): void {
    for (const alive of TeamRunApp.aliveOf(started))
      ProcessControl.stop(alive.pid);
  }

  public async endByForceAsync(): Promise<void> {
    const runtime = this.runtimeProcesses();
    const pid = await this.electronApp.evaluate(() => process.pid);
    if (process.platform === "win32")
      ProcessControl.stop(pid);
    else
      ProcessControl.stopGroup(pid);
    TeamRunApp.stopAlive(runtime);
    await this.waitForExitAsync();
  }

  private static argumentsOf(pid: number): readonly string[] {
    try {
      return readFileSync(path.join(TeamRunApp.PROCESSES, String(pid), "cmdline"), "utf8").split("\0");
    }
    catch {
      return [];
    }
  }

  private static get electron(): string {
    return String(createRequire(path.join(TeamRunApp.APP_ROOT, "package.json"))("electron"));
  }

  public async startAsync(variables: Readonly<Record<string, string>> = {}, preloads: readonly string[] = [], switches: readonly string[] = []): Promise<Page> {
    const environment = TeamRunApp.environmentOf(process.platform, process.env, { ...variables, [TeamRunApp.REGISTRY_LOG_VARIABLE]: this.registryLog,
      [TeamRunApp.CRASH_FOLDER_VARIABLE]: this.crashFolder }, this.home, this.bin, this.codexLog);
    const hanging = new HangingStart();
    await hanging.refuseStuckAsync();
    const application = await hanging.watchAsync(_electron.launch({
      executablePath: TeamRunApp.electron,
      args: [...[TeamRunApp.CRASH_RECORDER, ...preloads, TeamRunApp.REGISTRY_DOUBLE].flatMap(t => ["-r", t]), TeamRunApp.MAIN,
        `--data-dir=${this.data}`, `--device-dir=${this.device}`, ...TeamRunApp.LAUNCH_ARGUMENTS, ...process.platform === "linux" ? TeamRunApp.LINUX_ARGUMENTS : [],
        ...process.platform === "darwin" ? [TeamRunApp.MAC_MOCK_KEYCHAIN] : [], ...switches],
      cwd: TeamRunApp.APP_ROOT,
      env: environment
    }));
    this.application = application;
    const child = application.process();
    const pid = child.pid;
    if (process.platform !== "win32" && !Object.isUndefined(pid))
      LaunchedApps.add(pid);
    this.child = child;
    this.hasExited = false;
    child.stdout?.on("data", (data: Buffer) => this.output.push(data.toString()));
    child.stderr?.on("data", (data: Buffer) => this.output.push(data.toString()));
    child.once("exit", () => {
      if (!Object.isUndefined(pid))
        LaunchedApps.remove(pid);
      if (this.child === child)
        this.hasExited = true;
      void TeamRunApp.letGoAsync(child);
    });
    if (this.isTraced) {
      await application.context().tracing.start({ screenshots: true, snapshots: true });
      this.isTracing = true;
    }
    const window = await application.firstWindow();
    await PointerPlace.watchAsync(window);
    window.on("pageerror", t => this.failures.push(`renderer: ${t.message}`));
    window.on("console", t => this.console.push(`${t.type()}: ${t.text()}`));
    this.window = window;
    const asked = new WindowSize(TeamRunApp.DESKTOP_DEFAULT_WIDTH, TeamRunApp.DESKTOP_DEFAULT_HEIGHT);
    const area = await application.evaluate(({ BrowserWindow, screen }, { width, height }) => {
      for (const shown of BrowserWindow.getAllWindows()) {
        shown.setContentSize(width, height);
        shown.center();
      }
      return screen.getPrimaryDisplay().workArea;
    }, asked);
    const scale = await application.evaluate(({ screen }) => screen.getPrimaryDisplay().scaleFactor);
    const wanted = TeamRunApp.givenFor(asked, scale, area.width);
    let previous = String.empty;
    const unsettled = async (): Promise<string> => {
      const sizes = await application.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()
        .map((t): IWindowBounds => ({ content: t.getContentBounds(), bounds: t.getBounds() })));
      const inner = await window.evaluate((): Size => ({ width: innerWidth, height: innerHeight }));
      const shown = JSON.stringify([sizes, inner]);
      const isSettled = shown === previous;
      previous = shown;
      const misfits = sizes.filter(t => !TeamRunApp.fits(t.content.width, wanted.width, t.bounds.width, area.width)
        || !TeamRunApp.fits(t.content.height, wanted.height, t.bounds.height, area.height));
      return isSettled && misfits.length === 0 && sizes.some(t => t.content.width === inner.width && t.content.height === inner.height) ? String.empty : shown;
    };
    await expect.poll(unsettled, {
      message: `the window at Desktop's default size, which the specs were written against, or as near it as a screen whose work area is ${area.width}×${area.height} allows`,
      ...TeamRunApp.pollOf(30_000) }).toBe(String.empty);
    return window;
  }

  private static givenFor(asked: WindowSize, scale: number, room: number): WindowSize {
    const isRounded = process.platform === "linux" && scale === TeamRunApp.LINUX_ROUNDED_SCALE && room >= TeamRunApp.LINUX_ROUNDED_WIDTH;
    return isRounded ? new WindowSize(TeamRunApp.LINUX_ROUNDED_WIDTH, asked.height) : asked;
  }

  private static fits(content: number, wanted: number, bound: number, room: number): boolean {
    return content === wanted || (content < wanted && bound >= room);
  }

  public async openChatAsync(variables: Readonly<Record<string, string>> = {}, preloads: readonly string[] = [],
    switches: readonly string[] = []): Promise<Page> {
    const page = await this.startAsync(variables, preloads, switches);
    const providers = page.locator("nol-teamrun-providers-view");
    await expect(providers.getByRole("note", { name: "Welcome to TeamRun" })).toBeVisible({ timeout: 60_000 });
    const found = providers.getByRole("button", { name: /^Add (?![Pp]rovider$)/ });
    await found.click({ timeout: 60_000 });
    await expect(found).toBeHidden({ timeout: 60_000 });
    await TeamRunApp.continueAsync(providers);
    const teammate = providers.getByRole("form", { name: "Your first teammate" });
    await teammate.getByRole("button", { name: "Start chatting", exact: true }).click();
    await expect(teammate).toBeHidden();
    await expect(page.getByRole("button", { name: "Add files", exact: true })).toBeEnabled({ timeout: 60_000 });
    return page;
  }

  public static async continueAsync(providers: Locator): Promise<void> {
    await TeamRunApp.untilSignedInAsync(providers);
    await providers.getByRole("button", { name: "Continue", exact: true }).click({ timeout: 60_000 });
  }

  public static async untilSignedInAsync(providers: Locator): Promise<void> {
    await expect(providers.getByRole("button", { name: "Continue", exact: true })).toBeEnabled({ timeout: 0 });
  }

  public static async untilSearchedAsync(providers: Locator): Promise<void> {
    await expect(providers.locator(".nol-teamrun-searched")).toBeAttached({ timeout: 0 });
  }

  public async nameLocalSitesAsync(origins: string): Promise<void> {
    const search = this.page.getByRole("searchbox", { name: "Search settings", exact: true });
    const sitesAsync = async (): Promise<Locator> => {
      await this.page.getByRole("button", { name: "Settings", exact: true }).click();
      await search.fill("browser.localSites");
      return this.page.getByRole("textbox", { name: "Sites on this computer or network", exact: true });
    };
    const sites = await sitesAsync();
    await sites.fill(origins);
    await sites.blur();
    await search.fill("no such setting");
    await expect(sites).toBeHidden();
    await expect(await sitesAsync()).toHaveValue(origins, { timeout: 30_000 });
    await this.page.getByRole("tree").locator(".nol-teamrun-conversation-row[aria-selected='true'] .nol-teamrun-conversation-title").click();
  }

  public async sendAsync(text: string): Promise<void> {
    await this.submitAsync(text);
    await expect(this.composer).toHaveValue("");
  }

  public async submitAsync(text: string): Promise<void> {
    await this.composer.fill(text);
    const send = this.page.getByRole("button", { name: "Send", exact: true });
    await expect(send).toBeEnabled({ timeout: 60_000 });
    await send.click();
  }

  public quit(): string {
    return this.run(TeamRunApp.QUIT_ARGUMENTS);
  }

  public async quitStoppingWorkAsync(): Promise<string> {
    const quitting = this.startQuitAsync();
    const stop = this.page.getByRole("dialog", { name: TeamRunApp.QUIT_QUESTION }).getByRole("button", { name: TeamRunApp.STOP_AND_QUIT });
    await stop.waitFor({ timeout: TeamRunApp.QUIT_QUESTION_TIMEOUT });
    await stop.click({ noWaitAfter: true }).catch((error: unknown) => {
      if (!this.page.isClosed())
        throw error;
    });
    return await quitting;
  }

  public editStoredLayout(edit: (layout: unknown) => unknown): unknown {
    const database = new DatabaseSync(path.join(this.appData, TeamRunApp.SHELL_DATABASE));
    try {
      const rows = database.prepare("SELECT device, window, layout FROM window_states WHERE layout IS NOT NULL").all();
      const [row, ...others] = rows;
      const device = row?.["device"];
      const shown = row?.["window"];
      const stored = row?.["layout"];
      if (others.length > 0 || !Object.isString(device) || !Object.isString(shown) || !Object.isString(stored))
        throw new Error(`Expected one stored window layout, found ${rows.length}.`);
      const parsed: unknown = JSON.parse(stored);
      const edited = edit(parsed);
      database.prepare("UPDATE window_states SET layout = ? WHERE device = ? AND window = ?").run(JSON.stringify(edited), device, shown);
      return edited;
    }
    finally {
      database.close();
    }
  }

  public oweSearchIndex(): void {
    const database = new DatabaseSync(path.join(this.appData, TeamRunApp.MODULE_DATABASE), { timeout: TeamRunApp.DATABASE_TIMEOUT });
    try {
      database.exec("INSERT INTO owedReclaims (work, generation) VALUES ('index', 1)");
    }
    finally {
      database.close();
    }
  }

  public openFolder(folder: string): string {
    const opened = this.run(["teamrun", "open-folder", folder, "--json"]);
    const id = /"id":"([0-9a-f-]{36})"/u.exec(opened)?.[1];
    if (Object.isUndefined(id))
      throw new Error(`Opening the folder named no project: ${opened}`);
    return id;
  }

  public readPagesAsync(script: string): Promise<readonly string[]> {
    return this.inPagesAsync(script);
  }

  public async stopPagesAsync(): Promise<void> {
    await this.inPagesAsync(TeamRunApp.PAGE_STOP);
  }

  public async releasePagesAsync(): Promise<void> {
    await this.inPagesAsync(null);
  }

  public async recordPageViewsAsync(): Promise<void> {
    const since = Date.now();
    await this.electronApp.evaluate(({ app, webContents }, asked) => {
      const history: string[] = [];
      globalThis.pageViewHistory = history;
      const kindOf = (address: string): string => new RegExp(asked.pattern, "u").test(address) ? "page"
        : address === "" || address === "about:blank" ? "blank" : "other";
      const watch = (contents: WebContents, how: string): void => {
        const note = (line: string): void => {
          history.push(`${String(Date.now() - asked.since).padStart(7)} ms main: contents ${String(contents.id)} ${line}`);
        };
        note(`${how}, type=${contents.getType()}`);
        contents.on("will-attach-webview", () => note("asks for a web view"));
        contents.on("did-attach-webview", (_, guest) => note(`attached web view contents ${String(guest.id)}`));
        contents.on("did-start-loading", () => note("started loading"));
        contents.on("did-navigate", (_, address) => note(`went to a ${kindOf(address)} address`));
        contents.on("did-finish-load", () => note(`loaded a ${kindOf(contents.getURL())} address`));
        contents.on("did-fail-load", (_, code, description, __, isMainFrame) =>
          note(`failed to load, ${String(code)} ${description}, main frame=${String(isMainFrame)}`));
        contents.on("render-process-gone", (_, details) => note(`lost its renderer, ${details.reason}`));
        contents.on("destroyed", () => note("destroyed"));
      };
      for (const contents of webContents.getAllWebContents())
        watch(contents, "was there");
      app.on("web-contents-created", (_, contents) => watch(contents, "made"));
    }, { since, pattern: TeamRunApp.PAGE_ADDRESS });
    await this.page.evaluate(start => {
      const history: string[] = [];
      globalThis.pageViewHistory = history;
      const count = (selector: string): string => String(document.querySelectorAll(selector).length);
      let seen = "";
      new MutationObserver(() => {
        const views = [...document.querySelectorAll("webview")];
        const covers = [...document.querySelectorAll(".nol-teamrun-page-state-heading")].map(t => (t.textContent ?? "").trim());
        const now = `page documents=${count("nol-teamrun-page-document")} view places=${count(".nol-teamrun-page-view")} web views=${String(views.length)} `
          + `shown=${String(views.filter(t => t.getBoundingClientRect().width > 0).length)} covers=[${covers.join("|")}]`;
        if (now !== seen)
          history.push(`${String(Date.now() - start).padStart(7)} ms window: ${now}`);
        seen = now;
      }).observe(document, { childList: true, subtree: true, characterData: true, attributes: true });
    }, since);
    this.isRecordingPageViews = true;
  }

  public run(args: readonly string[], environment: NodeJS.ProcessEnv = process.env): string {
    return this.runFor(args, TeamRunApp.QUIT_TIMEOUT, environment);
  }

  public runtimeProcesses(): readonly StartedProcess[] {
    return this.runtimeStatuses().map(t => new StartedProcess(t.pid, t.name, t.start));
  }

  public runtimeProcessesRunning(command: string): readonly StartedProcess[] {
    return this.runtimeStatuses().filter(t => t.command.includes(command)).map(t => new StartedProcess(t.pid, t.name, t.start));
  }

  private runtimeStatuses(): readonly ProcessStatus[] {
    if (process.platform !== "linux" && process.platform !== "win32" && process.platform !== "darwin")
      throw new Error("The quit check reads /proc on Linux and the process list on macOS and Windows, so it runs there only.");
    const statuses = TeamRunApp.statusesOf(null);
    const runtime = statuses.filter(t => this.isRuntime(t));
    const sessions = runtime.filter(t => t.session === t.pid).map(t => t.session);
    const found = TeamRunApp.withChildren([...runtime, ...statuses.filter(t => sessions.includes(t.session) && !runtime.includes(t))], statuses);
    return process.platform === "darwin" ? TeamRunApp.withGroups(found, statuses) : found;
  }

  private static withGroups(found: readonly ProcessStatus[], statuses: readonly ProcessStatus[]): readonly ProcessStatus[] {
    const all = [...found];
    for (const member of all)
      all.push(...statuses.filter(t => (t.session === member.session || t.parent === member.pid && BigInt(t.start) >= BigInt(member.start)) && !all.includes(t)));
    return all;
  }

  public static withChildren(found: readonly ProcessStatus[], statuses: readonly ProcessStatus[]): readonly ProcessStatus[] {
    const all = [...found];
    for (const parent of all)
      all.push(...statuses.filter(t => t.parent === parent.pid && BigInt(t.start) >= BigInt(parent.start) && !all.includes(t)));
    return all;
  }

  public pidFile(name: string): string {
    return path.join(this.work, `${name}${TeamRunApp.PID_SUFFIX}`);
  }

  public async waitForExitAsync(): Promise<number | null> {
    const child = this.child;
    if (Object.isNull(child) || !Object.isNull(child.exitCode) || !Object.isNull(child.signalCode))
      return child?.exitCode ?? null;
    return TeamRunApp.withinAsync(new Promise<number | null>(resolve => child.once("exit", code => resolve(code))), TeamRunApp.EXIT_TIMEOUT, null);
  }

  public async snapshotAsync(testInfo: TestInfo, name: string): Promise<void> {
    if (!Object.isNull(this.application))
      await TeamRunApp.endRefusedNavigationAsync(this.application, this.page.url());
    const tree = await this.page.locator("body").ariaSnapshot({ timeout: TeamRunApp.SNAPSHOT_TIMEOUT }).catch((error: unknown) => String(error));
    await testInfo.attach(`${name}.txt`, { body: tree, contentType: "text/plain" });
    if (testInfo.errors.length === 0)
      return;
    process.stdout.write(`${name}:\n${tree}\nconsole:\n${this.console.join("\n")}\n${this.readStoredMessages()}\n`);
  }

  private static async attachFramesAsync(testInfo: TestInfo, index: number, frames: string): Promise<void> {
    try {
      process.stdout.write(`drawn frames of window ${index}:\n${frames}\n`);
      await testInfo.attach(`frames-${index}.txt`, { body: frames, contentType: "text/plain" });
    }
    catch (error) {
      process.stdout.write(`The drawn frames of window ${index} weren't attached: ${String(error)}\n`);
    }
  }

  public async attachAsync(testInfo: TestInfo, failed: boolean, countsFrames: boolean = failed): Promise<void> {
    const application = this.application;
    const frames = countsFrames && !Object.isNull(application) ? new DrawnFrames(application) : null;
    for (const [index, window] of (application?.windows() ?? []).entries()) {
      if (window.isClosed() || window.url() === TeamRunApp.FULL_SCREEN_COVER)
        continue;
      if (!Object.isNull(application))
        await TeamRunApp.endRefusedNavigationAsync(application, window.url());
      const isHidden = !Object.isNull(application)
        && await TeamRunApp.withinAsync(HiddenPage.isHiddenAsync(application, window).catch(() => false), TeamRunApp.SNAPSHOT_TIMEOUT, false);
      const before = Object.isNull(frames) ? null : await frames.countAsync(window);
      const shot = isHidden ? null : await window.screenshot({ timeout: TeamRunApp.SNAPSHOT_TIMEOUT }).catch(() => null);
      const after = Object.isNull(frames) || isHidden ? null : await frames.countAsync(window);
      if (!Object.isNull(before))
        await TeamRunApp.attachFramesAsync(testInfo, index, DrawnFrames.describe(before, after, !Object.isNull(shot)));
      if (!Object.isNull(shot))
        await testInfo.attach(`window-${index}`, { body: shot, contentType: "image/png" });
      const tree = await window.locator("body").ariaSnapshot({ timeout: TeamRunApp.SNAPSHOT_TIMEOUT }).catch((error: unknown) => String(error));
      await testInfo.attach(`window-${index}.txt`, { body: `${window.url()}${isHidden ? ` ${HiddenPage.NOTE}` : ""}\n${tree}`, contentType: "text/plain" });
      if (failed)
        process.stdout.write(`window ${index}, ${window.url()}:\n${tree}\n`);
      if (!failed)
        continue;
      const composer = await TeamRunApp.withinAsync(TeamRunApp.readComposersAsync(window), TeamRunApp.SNAPSHOT_TIMEOUT,
        `reading them took over ${TeamRunApp.SNAPSHOT_TIMEOUT} ms`);
      await testInfo.attach(`composers-${index}.txt`, { body: composer, contentType: "text/plain" });
      process.stdout.write(`composers of window ${index}:\n${composer}\n`);
    }
    if (!Object.isNull(application)) {
      const views = await TeamRunApp.withinAsync(TeamRunApp.readWebViewsAsync(application), TeamRunApp.SNAPSHOT_TIMEOUT, `reading them took over ${TeamRunApp.SNAPSHOT_TIMEOUT} ms`);
      await testInfo.attach("web-views.txt", { body: views, contentType: "text/plain" });
      if (failed)
        process.stdout.write(`web views:\n${views}\n`);
    }
    if (!Object.isNull(application) && this.isRecordingPageViews) {
      const history = await TeamRunApp.withinAsync(this.readPageViewsAsync(application), TeamRunApp.SNAPSHOT_TIMEOUT,
        `reading it took over ${TeamRunApp.SNAPSHOT_TIMEOUT} ms`);
      await testInfo.attach("page-views.txt", { body: history, contentType: "text/plain" });
      if (failed)
        process.stdout.write(`page views:\n${history}\n`);
    }
    await testInfo.attach("main-output.txt", { body: this.output.join(""), contentType: "text/plain" });
    await testInfo.attach("console.txt", { body: this.console.join("\n"), contentType: "text/plain" });
    const logs = path.join(this.appData, "logs");
    const listed = existsSync(logs) ? readdirSync(logs).sort().map(t => path.join(logs, t)) : [];
    for (const [file, body] of TeamRunApp.readLogs([this.codexLog, this.registryLog, ...listed])) {
      await testInfo.attach(path.basename(file), { body, contentType: "text/plain" });
      if (failed)
        process.stdout.write(`${path.basename(file)}:\n${body.toString("utf8")}\n`);
    }
    if (failed && !Object.isNull(application)) {
      const stored = this.readStoredMessages();
      await testInfo.attach("messages.txt", { body: stored, contentType: "text/plain" });
      process.stdout.write(`messages:\n${stored}\n`);
    }
  }

  public readStoredMessages(): string {
    const until = Date.now() + TeamRunApp.STORED_TIMEOUT;
    const chats = this.readWithin(["teamrun", "list-chats", "--json"], until);
    const messages = [...chats.matchAll(/"id":"([0-9a-f-]{36})"/g)].flatMap(t => t.slice(1))
      .map(t => `${t}: ${this.readWithin(["teamrun", "list-messages", t, "--json"], until)}`);
    return [`chats: ${chats}`, ...messages].join("\n");
  }

  private readWithin(args: readonly string[], until: number): string {
    const left = until - Date.now();
    if (left <= 0)
      return `not read, as reading the stored messages took over ${TeamRunApp.STORED_TIMEOUT} ms`;
    try {
      return this.runFor(args, left);
    }
    catch (error) {
      return String(error);
    }
  }

  private runFor(args: readonly string[], limit: number, environment: NodeJS.ProcessEnv = process.env): string {
    const result = BoundedCommand.run(TeamRunApp.electron, this.cliArgumentsOf(args), { encoding: "utf8", env: TeamRunApp.cliEnvironment(environment) }, limit);
    return `${result.status} ${`${result.stdout ?? ""}${result.stderr ?? ""}`.trim()}`;
  }

  public static readComposersAsync(window: Page): Promise<string> {
    return window.evaluate(() => [...document.querySelectorAll("nol-teamrun-composer")].map(composer => {
      const box = composer.querySelector(".nol-teamrun-composer-text");
      const send = composer.querySelector(".nol-teamrun-composer-send");
      const deliver = composer.querySelector(".nol-teamrun-composer-deliver .nol-split-text-button-main");
      const active = document.activeElement;
      return JSON.stringify({
        text: box instanceof HTMLTextAreaElement ? box.value : null,
        selection: box instanceof HTMLTextAreaElement ? [box.selectionStart, box.selectionEnd] : null,
        isReadOnly: box instanceof HTMLTextAreaElement ? box.readOnly : null,
        isListOpen: box?.getAttribute("aria-expanded") ?? null,
        isSendDisabled: send instanceof HTMLButtonElement ? send.disabled : null,
        isDeliverDisabled: deliver instanceof HTMLButtonElement ? deliver.getAttribute("aria-disabled") === "true" : null,
        sendHolds: composer.querySelector(".nol-teamrun-composer-card")?.getAttribute("data-send-holds") ?? null,
        loading: composer.querySelector(".nol-teamrun-composer-loading")?.textContent ?? null,
        focus: active === null ? null : `${active.tagName.toLowerCase()}.${[...active.classList].join(".")}`
      });
    }).join("\n")).catch((error: unknown) => String(error));
  }

  public static readLogs(files: readonly string[]): readonly (readonly [string, Buffer])[] {
    return files.flatMap((file): (readonly [string, Buffer])[] => {
      try {
        return [[file, readFileSync(file)]];
      }
      catch (error) {
        if (error instanceof Error && "code" in error && TeamRunApp.UNREAD_LOG_CODES.includes(String(error.code)))
          return [];
        throw error;
      }
    });
  }

  public async keepTraceAsync(testInfo: TestInfo, failed: boolean): Promise<void> {
    const application = this.application;
    if (Object.isNull(application) || this.hasExited || !this.isTracing)
      return;
    this.isTracing = false;
    const file = testInfo.outputPath(TeamRunApp.TRACE_FILE);
    const failure = await TeamRunApp.withinAsync(application.context().tracing.stop(failed ? { path: file } : {}).then(() => null, (error: unknown) => String(error)),
      TeamRunApp.SNAPSHOT_TIMEOUT, `stopping it took over ${TeamRunApp.SNAPSHOT_TIMEOUT} ms`);
    if (!Object.isNull(failure))
      process.stdout.write(`The app's trace wasn't kept: ${failure}\n`);
  }

  public async runAsync(testInfo: TestInfo, use: (app: TeamRunApp) => Promise<void>, saved: SavedWork | null = null): Promise<void> {
    let isUsed = false;
    try {
      await use(this);
      isUsed = true;
    }
    finally {
      const failed = !isUsed || testInfo.status !== testInfo.expectedStatus;
      try {
        if (failed)
          await MachineState.attachAsync(testInfo);
        await this.keepTraceAsync(testInfo, failed);
        await this.attachAsync(testInfo, failed, !isUsed || testInfo.status !== "passed" && testInfo.status !== "skipped");
      }
      finally {
        try {
          await this.closeAsync(failed, saved);
        }
        finally {
          await this.attachCrashesAsync(testInfo);
        }
      }
    }
    expect(this.closeFault, "what was wrong with the app's exit when the test closed it").toBeNull();
    expect(this.liveRegistryRequests, "the requests the run made to the live ACP registry's host, which the ACP registry double refused").toEqual([]);
    expect(this.leftPrograms, `the runtime and its programs that still ran ${this.runtimeLimit} ms after the app ended, which the fixture then ended`).toEqual([]);
  }

  public async closeAsync(failed: boolean, saved: SavedWork | null = null): Promise<void> {
    try {
      await this.endAppAsync();
      await this.endRuntimeAsync();
      if (failed)
        this.stopStartedPrograms();
      else
        saved?.save(this.work);
    }
    finally {
      this.reached = TeamRunApp.liveRequestsOf(this.registryLog);
      this.recorded = CrashDump.describeAll(this.crashFolder);
      this.removeHeldWork();
    }
  }

  public async attachCrashesAsync(testInfo: TestInfo): Promise<void> {
    if (this.recorded.length === 0)
      return;
    const body = this.recorded.join("\n\n");
    await testInfo.attach("crashes.txt", { body, contentType: "text/plain" });
    process.stdout.write(`crashes of the app's processes:\n${body}\n`);
  }

  public static async letGoAsync(child: ChildProcess): Promise<void> {
    await TeamRunApp.withinAsync(new Promise<void>(resolve => child.once("close", () => resolve())), TeamRunApp.OUTPUT_TIMEOUT, undefined);
    child.stdout?.destroy();
    child.stderr?.destroy();
  }

  public static faultOf(code: number | null, signal: NodeJS.Signals | null): string | null {
    if (code === 0)
      return null;
    if (!Object.isNull(signal))
      return `the app was ended by ${signal}`;
    return Object.isNull(code) ? "the app was still running after its window closed" : `the app exited with code 0x${(code >>> 0).toString(16)}`;
  }

  public static liveRequestsOf(log: string): readonly string[] {
    if (!existsSync(log))
      return [];
    return readFileSync(log, "utf8").split(/\r?\n/).filter(t => t.startsWith(TeamRunApp.REFUSED_PREFIX)).map(t => t.slice(TeamRunApp.REFUSED_PREFIX.length));
  }

  private cliArgumentsOf(args: readonly string[]): string[] {
    return [TeamRunApp.CLI, ...args, `--device-dir=${this.device}`, `--data-dir=${this.appData}`];
  }

  private async startQuitAsync(): Promise<string> {
    const quitting = spawn(TeamRunApp.electron, this.cliArgumentsOf(TeamRunApp.QUIT_ARGUMENTS),
      { env: TeamRunApp.cliEnvironment(), timeout: TeamRunApp.QUIT_TIMEOUT, killSignal: "SIGKILL" });
    let output = "";
    quitting.stdout.setEncoding("utf8").on("data", (t: string) => {
      output += t;
    });
    quitting.stderr.setEncoding("utf8").on("data", (t: string) => {
      output += t;
    });
    const [status]: unknown[] = await once(quitting, "close");
    return `${String(status)} ${output.trim()}`;
  }

  private removeHeldWork(): void {
    if (process.platform !== "win32") {
      TeamRunApp.removeWork(this.work);
      return;
    }
    const ended = this.ended ?? WindowsProcesses.holdersOf(this.work, true);
    if (ended.lines.length > 0)
      process.stdout.write(`What still named the work folder ${WindowsProcesses.HOLDERS_WAIT_SECONDS} s after the app ended, and what it started: ${ended.lines.join(", ")}\n`);
    if (!Object.isNull(ended.failure))
      process.stdout.write(`Waiting for what names the work folder failed: ${ended.failure}\n`);
    try {
      TeamRunApp.removeWork(this.work);
    }
    catch (error) {
      const holders = WindowsProcesses.holdersOf(this.work, false);
      const named = Object.isNull(holders.failure) ? holders.lines.join(", ") || "none" : `unknown, since listing them failed: ${holders.failure}`;
      throw new Error(`${error instanceof Error ? error.message : String(error)}; the processes that still name the folder: ${named}`, { cause: error });
    }
  }

  private async endRuntimeAsync(): Promise<void> {
    if (process.platform === "win32") {
      this.ended = WindowsProcesses.endUnlessRuntimeWorks(this.work);
      if (!Object.isNull(this.ended))
        return;
    }
    if (await expect.poll(() => this.runtimeProcesses().length, TeamRunApp.pollOf(this.runtimeLimit)).toBe(0).then(() => true, () => false))
      return;
    const running = this.runtimeProcesses();
    if (running.length === 0)
      return;
    TeamRunApp.stopAlive(running);
    this.left = running.map(t => `${t.pid} ${t.name}`);
  }

  private static cliEnvironment(environment: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
    return { ...environment, ELECTRON_RUN_AS_NODE: "1" };
  }

  private static async endRefusedNavigationAsync(application: ElectronApplication, address: string): Promise<void> {
    const ended = application.evaluate(({ webContents }, shown) => Promise.all(webContents.getAllWebContents()
      .filter(t => !t.isDestroyed() && t.getURL() === shown)
      .map(t => t.executeJavaScript("history.replaceState(history.state, '', location.href)").then(() => null, () => null))), address);
    await TeamRunApp.withinAsync(ended.then(() => null, () => null), TeamRunApp.SNAPSHOT_TIMEOUT, null);
  }

  private static async readWebViewsAsync(application: ElectronApplication): Promise<string> {
    const guests = await Promise.all(application.windows().filter(t => !t.isClosed()).map(t => t.evaluate(() => [...document.querySelectorAll<IWebViewElement>("webview")].map(u => {
      const read = (call: () => number | string): string => {
        try {
          return String(call());
        }
        catch (error) {
          return `throws ${String(error)}`;
        }
      };
      const box = u.getBoundingClientRect();
      const style = getComputedStyle(u);
      return `guest connected=${u.isConnected} contents=${read(() => u.getWebContentsId())} url=${read(() => u.getURL())} partition=${u.getAttribute("partition")} size=${box.width}x${box.height} display=${style.display} visibility=${style.visibility}`;
    })).catch((error: unknown) => [`guests of ${t.url()} not read: ${String(error)}`])));
    const contents = await application.evaluate(({ webContents }) => webContents.getAllWebContents()
      .map(t => `contents ${t.id} type=${t.getType()} url=${t.getURL()} loading=${t.isLoading()} crashed=${t.isCrashed()}`))
      .catch((error: unknown) => [`web contents not read: ${String(error)}`]);
    return [...guests.flat(), ...contents].join("\n");
  }

  private async readPageViewsAsync(application: ElectronApplication): Promise<string> {
    const main = await application.evaluate(() => globalThis.pageViewHistory ?? ["the main process kept no history"])
      .catch((error: unknown) => [`the main process's history not read: ${String(error)}`]);
    const window = Object.isNull(this.window) ? ["the window is gone"]
      : await this.window.evaluate(() => globalThis.pageViewHistory ?? ["the window kept no history"])
        .catch((error: unknown) => [`the window's history not read: ${String(error)}`]);
    return [...main, ...window].sort().join("\n");
  }

  private inPagesAsync(script: string | null): Promise<readonly string[]> {
    return this.electronApp.evaluate(({ webContents }, asked) => Promise.all(webContents.getAllWebContents()
      .filter(t => new RegExp(asked.pattern, "u").test(t.getURL()) && !t.isLoading())
      .map(async t => String(asked.script === null ? await t.debugger.sendCommand("Runtime.terminateExecution") : await t.executeJavaScript(asked.script)))),
    { pattern: TeamRunApp.PAGE_ADDRESS, script });
  }

  public static async withinAsync<T>(promise: Promise<T>, limit: number, fallback: T): Promise<T> {
    let timer: NodeJS.Timeout | undefined;
    try {
      return await Promise.race([promise, new Promise<T>(resolve => {
        timer = setTimeout(() => resolve(fallback), limit);
      })]);
    }
    finally {
      clearTimeout(timer);
    }
  }

  private async endAppAsync(): Promise<void> {
    const application = this.application;
    if (Object.isNull(application))
      return;
    const closed = this.hasExited || await TeamRunApp.withinAsync(application.close().then(() => true, () => false), TeamRunApp.CLOSE_TIMEOUT, false);
    const pid = this.child?.pid;
    if (!closed && !this.hasExited && !Object.isUndefined(pid)) {
      ProcessControl.stopGroup(pid);
      await this.waitForExitAsync();
      return;
    }
    const code = await this.waitForExitAsync();
    this.fault = TeamRunApp.faultOf(code, this.child?.signalCode ?? null);
  }

  private isRuntime(status: ProcessStatus): boolean {
    if (process.platform === "win32") {
      const command = status.command.replaceAll("\\", "/").toLowerCase();
      return command.includes(TeamRunApp.RUNTIME_ENTRY) && command.includes(TeamRunApp.DATA_ARGUMENT) && command.includes(this.appData.replaceAll("\\", "/").toLowerCase());
    }
    if (process.platform === "darwin")
      return status.command.includes(TeamRunApp.RUNTIME_ENTRY) && ["=", " "].some(t => `${status.command} `.includes(` ${TeamRunApp.DATA_ARGUMENT}${t}${this.appData} `));
    const args = TeamRunApp.argumentsOf(status.pid);
    return args.some(t => t.endsWith(TeamRunApp.RUNTIME_ENTRY))
      && args.some((t, index) => t === `${TeamRunApp.DATA_ARGUMENT}=${this.appData}` || (t === this.appData && args[index - 1] === TeamRunApp.DATA_ARGUMENT));
  }

  private stopStartedPrograms(): void {
    for (const file of readdirSync(this.work).filter(t => t.endsWith(TeamRunApp.PID_SUFFIX)).map(t => path.join(this.work, t))) {
      const pid = TeamRunApp.readPid(file);
      if (!Object.isNull(pid) && ProcessControl.isRunning(pid) && ProcessControl.startedBefore(pid, file))
        ProcessControl.stop(pid);
    }
  }
}

export const test = base.extend<ITeamRunFixtures>({
  isAppTraced: [false, { option: true }],
  runtimeLimit: [TeamRunApp.RUNTIME_TIMEOUT, { option: true }],
  startedTest: [async ({}, use, testInfo) => {
    StartedTests.begin(`${testInfo.titlePath.join(" › ")}, line ${testInfo.line}`);
    await use();
    StartedTests.end();
  }, { auto: true }],
  savedWork: [null, { option: true }],
  app: async ({ isAppTraced, runtimeLimit, savedWork }, use, testInfo) => {
    await new TeamRunApp(isAppTraced, runtimeLimit, savedWork).runAsync(testInfo, use);
  }
});
