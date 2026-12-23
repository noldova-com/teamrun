/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ChildProcessByStdio, spawn } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { delimiter, dirname, extname, isAbsolute, join, resolve } from "node:path";
import type { Readable, Writable } from "node:stream";

import "@noldova/context.core";

import { GitCheckException } from "../../exceptions/git-check.exception.js";
import { IgnoredPaths } from "../../models/ignored-paths.js";
import { Resources } from "../../resources.js";
import { ProgramOutput } from "../programs/program-output.js";

export class GitIgnores {
  public async hasHistoryBeforeAsync(folder: string, since: number, signal: AbortSignal): Promise<boolean> {
    signal.throwIfAborted();
    const git = GitIgnores.locate();
    if (Object.isNull(git))
      return false;
    const lastSecond = Math.floor(since / Resources.millisecondsPerSecond) - 1;
    const args = [...Resources.gitHistoryArguments, `${Resources.gitMinimumAgeOption}${lastSecond}`, Resources.gitHeadFileName];
    try {
      const commit = await GitIgnores.runAsync(git, folder, args, String.empty, Resources.gitListedExitCodes, signal);
      return commit.trim().length > 0;
    }
    catch (error) {
      if (error instanceof GitCheckException)
        return false;
      throw error;
    }
  }

  public async ignoredAsync(folder: string, paths: readonly string[], signal?: AbortSignal): Promise<IgnoredPaths> {
    if (paths.length === 0)
      return IgnoredPaths.checked(new Set<string>());
    if (signal?.aborted === true)
      return IgnoredPaths.unchecked;
    try {
      const git = GitIgnores.locate();
      if (Object.isNull(git))
        return GitIgnores.unanswered(folder);
      const inside = paths.filter(t => !isAbsolute(t) && t !== Resources.parentDirectory
        && !t.startsWith(`${Resources.parentDirectory}${Resources.checkpointPathSeparator}`));
      const isIgnored = GitIgnores.matcher(await GitIgnores.ignoredPathsAsync(git, folder, inside, signal));
      return IgnoredPaths.checked(new Set(paths.filter(isIgnored)));
    }
    catch (error) {
      if (error instanceof GitCheckException)
        return GitIgnores.unanswered(folder);
      throw error;
    }
  }

  private static unanswered(folder: string): IgnoredPaths {
    let current = resolve(folder);
    while (!existsSync(join(current, Resources.gitDirectoryName))) {
      const parent = dirname(current);
      if (parent === current)
        return IgnoredPaths.checked(new Set<string>());
      current = parent;
    }
    return IgnoredPaths.unchecked;
  }

  private static locate(): string | null {
    const name = `${Resources.gitExecutable}${extname(process.execPath)}`;
    return String(process.env[Resources.pathVariable]).split(delimiter).filter(t => isAbsolute(t)).map(t => join(t, name))
      .find(t => GitIgnores.isProgram(t)) ?? null;
  }

  private static isProgram(path: string): boolean {
    return existsSync(path) && statSync(path).isFile() && !GitIgnores.isStub(path);
  }

  private static isStub(path: string): boolean {
    return !GitIgnores.hasDeveloperFolder() && GitIgnores.standInsOnThisComputer().includes(path);
  }

  private static standInsOnThisComputer(): readonly string[] {
    return Resources.gitStubPaths.filter(() => existsSync(Resources.gitStubMarkerPath));
  }

  private static hasDeveloperFolder(): boolean {
    const chosen = process.env[Resources.developerFolderVariable];
    return Object.isString(chosen) ? existsSync(chosen) : Resources.developerFolders.some(t => existsSync(t));
  }

  private static matcher(listed: readonly string[]): (path: string) => boolean {
    const names = new Set(listed);
    return path => names.has(path) || GitIgnores.isUnder(path, t => names.has(`${t}${Resources.checkpointPathSeparator}`));
  }

  private static isUnder(path: string, isFolder: (folder: string) => boolean): boolean {
    for (let parent = GitIgnores.parentOf(path); parent.length > 0; parent = GitIgnores.parentOf(parent)) {
      if (isFolder(parent))
        return true;
    }
    return false;
  }

  private static topsOf(folder: string, paths: readonly string[]): readonly string[] {
    const tops = new Set<string>();
    const found = new Map<string, boolean>();
    const exists = (parent: string): boolean => {
      let known = found.get(parent);
      if (Object.isUndefined(known)) {
        known = existsSync(join(folder, parent));
        found.set(parent, known);
      }
      return known;
    };
    for (const path of paths) {
      let top = path;
      let parent = GitIgnores.parentOf(top);
      while (parent.length > 0 && !exists(parent)) {
        top = parent;
        parent = GitIgnores.parentOf(top);
      }
      tops.add(top === path ? path : `${top}${Resources.checkpointPathSeparator}`);
    }
    return [...tops];
  }

  private static parentOf(path: string): string {
    return path.slice(0, Math.max(0, path.lastIndexOf(Resources.checkpointPathSeparator)));
  }

  private static async ignoredPathsAsync(git: string, folder: string, paths: readonly string[],
    signal: AbortSignal | undefined): Promise<readonly string[]> {
    const staged = await GitIgnores.runAsync(git, folder, Resources.gitListStagedArguments, String.empty, Resources.gitListedExitCodes, signal);
    const entries = GitIgnores.split(staged);
    const tracked = new Set(entries.map(t => GitIgnores.stagedPathOf(t)));
    const links = new Set(entries.filter(t => t.startsWith(Resources.gitlinkPrefix)).map(t => GitIgnores.stagedPathOf(t)));
    const asked = (path: string): boolean => !tracked.has(path) && !GitIgnores.isUnder(path, t => links.has(t));
    const untracked = paths.filter(asked);
    const tops = GitIgnores.topsOf(folder, untracked).filter(asked);
    const ignoredTops = await GitIgnores.checkAsync(git, folder, tops, signal);
    const isTopIgnored = GitIgnores.matcher(ignoredTops);
    const isTop = new Set(tops);
    const rest = untracked.filter(t => !isTop.has(t) && !isTopIgnored(t));
    return [...ignoredTops, ...await GitIgnores.checkAsync(git, folder, rest, signal)];
  }

  private static stagedPathOf(entry: string): string {
    return entry.slice(entry.indexOf(Resources.gitStagedPathSeparator) + 1);
  }

  private static async checkAsync(git: string, folder: string, paths: readonly string[], signal: AbortSignal | undefined): Promise<readonly string[]> {
    return paths.length === 0 ? [] : GitIgnores.split(await GitIgnores.runAsync(git, folder, Resources.gitCheckIgnoreArguments,
      paths.map(t => `${Resources.gitLiteralPathPrefix}${t}${Resources.nullSeparator}`).join(String.empty), Resources.gitCheckedExitCodes, signal))
      .map(t => t.slice(Resources.gitLiteralPathPrefix.length));
  }

  private static split(output: string): readonly string[] {
    return output.split(Resources.nullSeparator).filter(t => t.length > 0);
  }

  private static timeLimit(): number {
    const value = Number(process.env[Resources.gitTimeoutVariable]);
    return Number.isSafeInteger(value) && value > 0 ? value : Resources.gitTimeout;
  }

  private static start(git: string, folder: string, commandArguments: readonly string[]): ChildProcessByStdio<Writable, Readable, null> {
    try {
      return spawn(git, [Resources.gitFolderOption, folder, ...Resources.gitSafeArguments, ...commandArguments], {
        cwd: dirname(git),
        env: { ...process.env, [Resources.gitOptionalLocksVariable]: Resources.gitOptionalLocksDisabled, [Resources.gitProtocolsVariable]: String.empty },
        stdio: ["pipe", "pipe", "ignore"],
        windowsHide: true
      });
    }
    catch {
      throw new GitCheckException();
    }
  }

  private static runAsync(git: string, folder: string, commandArguments: readonly string[], input: string, accepted: readonly number[],
    signal: AbortSignal | undefined): Promise<string> {
    return new Promise((resolve, reject) => {
      const child = GitIgnores.start(git, folder, commandArguments);
      let output = String.empty;
      const stop = (): boolean => child.kill();
      const timer = setTimeout(stop, GitIgnores.timeLimit());
      const settle = (code: number | null | Error): void => {
        clearTimeout(timer);
        signal?.removeEventListener(Resources.abortEvent, stop);
        child.stdin.destroy();
        child.stdout.destroy();
        if (accepted.some(t => t === code))
          resolve(output);
        else
          reject(new GitCheckException());
      };
      child.stdout.setEncoding(Resources.utf8Encoding);
      child.stdout.on(Resources.dataEvent, (text: string) => {
        output += text;
      });
      ProgramOutput.pace(child.stdout);
      child.stdin.on(Resources.errorEvent, stop);
      child.once(Resources.errorEvent, settle);
      child.once(Resources.exitEvent, (code: number | null) => void ProgramOutput.readRestAsync(child.stdout).then(() => settle(code)));
      child.stdin.end(input);
      signal?.addEventListener(Resources.abortEvent, stop, { once: true });
    });
  }
}
