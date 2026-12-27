/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFileSync } from "node:fs";

import "@noldova/context.core";
import { type ProcessIdentity, ProcessTreeEndOptions } from "@noldova/context.processes";
import type { ILog, ITimer } from "@noldova/teamrun.core";

import type { IContextProcessTree } from "../../interfaces/i-context-process-tree.js";
import type { ILeftoverSweep } from "../../interfaces/i-leftover-sweep.js";
import type { IOrphanSweep } from "../../interfaces/i-orphan-sweep.js";
import type { IPowershellSession } from "../../interfaces/i-powershell-session.js";
import type { IProcessTree } from "../../interfaces/i-process-tree.js";
import { CommandResult } from "../../models/command-result.js";
import { LeftProcess } from "../../models/left-process.js";
import { ListedProcess } from "../../models/listed-process.js";
import { OrphanSearch } from "../../models/orphan-search.js";
import { ProcessCommand } from "../../models/process-command.js";
import { ProcessListRow } from "../../models/process-list-row.js";
import { Resources } from "../../resources.js";
import type { CommandRunner } from "./command-runner.js";
import { ContextProcessTree } from "./context-process-tree.js";
import { StopSession } from "./stop-session.js";

export class ProcessTree implements IProcessTree, IOrphanSweep, ILeftoverSweep {
  private readonly platform: string;
  private readonly runner: CommandRunner;
  private readonly environment: NodeJS.ProcessEnv;
  private readonly timeout: number;
  private readonly timer: ITimer;
  private readonly grace: number;
  private readonly kill: (processId: number, signal: NodeJS.Signals | 0) => void;
  private readonly session: IPowershellSession | null;
  private readonly read: (path: string) => string;
  private readonly log: ILog | null;
  private readonly contextTree: IContextProcessTree;
  private readonly noted: Map<number, ReadonlyMap<number, number>> = new Map();

  public constructor(platform: string, runner: CommandRunner, environment: NodeJS.ProcessEnv, timeout: number, timer: ITimer, grace: number,
    kill: (processId: number, signal: NodeJS.Signals | 0) => void = (processId, signal) => { process.kill(processId, signal); },
    session: IPowershellSession | null = null, read: (path: string) => string = path => readFileSync(path, Resources.utf8Encoding), log: ILog | null = null,
    contextTree: IContextProcessTree = new ContextProcessTree()) {
    this.platform = platform;
    this.runner = runner;
    this.environment = environment;
    this.timeout = timeout;
    this.timer = timer;
    this.grace = grace;
    this.kill = kill;
    this.session = session;
    this.read = read;
    this.log = log;
    this.contextTree = contextTree;
  }

  public async endTree(processId: number, startedBy: number, ancestorId: number): Promise<boolean> {
    const windows = this.platform === Resources.windowsPlatform;
    const stop = new StopSession(this.session);
    const started = this.timer.now();
    const listing = await this.run(null, Resources.psProcessListArguments, stop).catch(() => null);
    const start = listing?.get(processId)?.start;
    if (Object.isNullOrUndefined(listing) || Object.isUndefined(start) || !(start <= startedBy) || !ProcessTree.descends(listing, processId, ancestorId)) {
      this.writeTimes(stop, started, false);
      return false;
    }
    if (windows) {
      this.writeTimes(stop, started, !await this.endOnWindows(listing, new Map([[processId, start]]), stop));
      return true;
    }
    await this.end(await this.freeze(listing, new Map([[processId, start]])));
    return true;
  }

  public async endOwnTree(processId: number, startedBy: number): Promise<boolean> {
    const root = await this.rootOf(processId);
    if (Object.isUndefined(root) || !(root.startTime <= startedBy))
      return false;
    return this.contextTree.endAsync(root, this.endOptions()).then(() => true, (error: Error) => this.endFailed(processId, error));
  }

  public async endDescendants(processId: number): Promise<void> {
    if (this.platform === Resources.windowsPlatform) {
      const listing = await this.run(null, Resources.psProcessListArguments, new StopSession(this.session)).catch(() => null);
      const start = listing?.get(processId)?.start;
      if (!Object.isNullOrUndefined(listing) && !Object.isUndefined(start))
        this.noted.set(processId, new Map([...ProcessTree.treeOf(listing, new Map([[processId, start]]))].filter(([id]) => id !== processId)));
      return;
    }
    const root = await this.rootOf(processId);
    if (!Object.isUndefined(root))
      await this.contextTree.endDescendantsAsync(root, this.endOptions()).catch((error: Error) => this.endFailed(processId, error));
  }

  public endLeftovers(processId: number, launched: number, exited: number): Promise<void> {
    return this.endAllLeftoversAsync([new LeftProcess(processId, launched, exited)]);
  }

  public async endAllLeftoversAsync(exits: readonly LeftProcess[]): Promise<void> {
    if (this.platform === Resources.windowsPlatform) {
      const stop = new StopSession(this.session);
      const started = this.timer.now();
      const listing = await this.run(null, Resources.psProcessListArguments, stop).catch(() => null);
      const left = new Map(exits.flatMap(e => [...this.noted.get(e.processId) ?? []]));
      for (const [id, entry] of listing ?? [])
        if (exits.some(t => entry.parent === t.processId && entry.start >= t.launched && entry.start <= t.exited))
          left.set(id, entry.start);
      exits.forEach(t => this.noted.delete(t.processId));
      this.writeTimes(stop, started, !Object.isNull(listing) && left.size > 0 && !await this.endOnWindows(listing, left, stop));
      return;
    }
    const groups = await this.run(null, Resources.psProcessGroupArguments).catch(() => null);
    if (Object.isNull(groups))
      return;
    const left = exits.filter(e => !groups.has(e.processId)).flatMap(e => {
      const members = [...groups].filter(([, t]) => t.parent === e.processId && t.start + Resources.psStartTolerance > e.launched);
      return members.some(([, t]) => t.start <= e.exited) ? members.map(([id]) => id) : [];
    });
    await this.waitForEnd(left.filter(id => this.signal(id, Resources.killSignal)));
  }

  public async endOrphaned(processId: number, isRunning: () => boolean, threadIds: readonly string[], stop: () => Promise<void>): Promise<readonly number[]> {
    const listing = await this.run().catch(() => null);
    const start = listing?.get(processId)?.start;
    if (Object.isNullOrUndefined(listing) || Object.isUndefined(start) || !isRunning()) {
      await stop();
      return [];
    }
    const roots = new Set([...listing].filter(([id, t]) => t.parent === processId && t.start >= start && threadIds.includes(this.threadOf(id) ?? String.empty))
      .map(([id]) => id));
    if (roots.size === 0) {
      await stop();
      return [];
    }
    const before = ProcessTree.treeOf(listing, new Map([[processId, start]]));
    await stop();
    let found = await this.orphansOf(processId, roots, listing, before, new OrphanSearch(listing, new Map<number, number>(), false));
    for (let waited = 0; waited < this.grace && !Object.isNull(found) && !found.rootsGone; waited += Resources.processTreeGracePoll) {
      await this.timer.delayAsync(Resources.processTreeGracePoll, new AbortController().signal);
      found = await this.orphansOf(processId, roots, listing, before, found);
    }
    if (Object.isNull(found) || found.orphans.size === 0)
      return [];
    await this.end(await this.freeze(found.listing, found.orphans));
    return [...found.orphans.keys()];
  }

  private async rootOf(processId: number): Promise<ProcessIdentity | undefined> {
    if (!(processId > 0))
      return undefined;
    return this.contextTree.readAsync(processId).catch((error: Error) => {
      this.endFailed(processId, error);
      return undefined;
    });
  }

  private endOptions(): ProcessTreeEndOptions {
    return new ProcessTreeEndOptions(this.platform === Resources.windowsPlatform ? 0 : this.grace, this.timeout);
  }

  private endFailed(processId: number, error: Error): boolean {
    this.log?.write(Resources.formatTreeEndFailed(processId, error.name));
    return false;
  }

  private threadOf(processId: number): string | null {
    try {
      return this.read(Resources.formatProcessEnvironmentPath(processId)).split(Resources.processEnvironmentSeparator)
        .find(t => t.startsWith(Resources.codexThreadEntryPrefix))?.slice(Resources.codexThreadEntryPrefix.length) ?? null;
    }
    catch {
      return null;
    }
  }

  private async orphansOf(processId: number, roots: ReadonlySet<number>, first: ReadonlyMap<number, ProcessListRow>,
    before: ReadonlyMap<number, number>, last: OrphanSearch): Promise<OrphanSearch | null> {
    const listing = await this.run().catch(() => null);
    if (Object.isNull(listing))
      return last;
    if (listing.get(processId)?.start !== before.get(processId))
      return null;
    const alive = (id: number): boolean => listing.get(id)?.start === before.get(id);
    const gone = new Set([...roots].filter(id => !alive(id)));
    const orphans = new Map([...before].filter(([id]) => id !== processId && alive(id) && ProcessTree.under(first, processId, id, gone)
      && !ProcessTree.descends(listing, id, processId)));
    return new OrphanSearch(listing, orphans, gone.size === roots.size);
  }

  private async end(frozen: ReadonlyMap<number, number>): Promise<void> {
    for (const id of frozen.keys())
      this.signal(id, Resources.terminateSignal);
    for (const id of frozen.keys())
      this.signal(id, Resources.continueSignal);
    await this.waitForEnd([...frozen.keys()]);
    const left = await this.run().catch(() => null);
    if (!Object.isNull(left))
      for (const id of (await this.freeze(left, frozen)).keys())
        this.signal(id, Resources.killSignal);
  }

  private async waitForEnd(processIds: readonly number[]): Promise<void> {
    for (let waited = 0; waited < this.grace && processIds.some(t => this.signal(t, 0)); waited += Resources.processTreeGracePoll)
      await this.timer.delayAsync(Resources.processTreeGracePoll, new AbortController().signal);
  }

  private async freeze(listing: ReadonlyMap<number, ProcessListRow>, known: ReadonlyMap<number, number>): Promise<Map<number, number>> {
    const frozen = new Map<number, number>();
    const tried = new Map<number, number>();
    let tree = new Map(known);
    let current: ReadonlyMap<number, ProcessListRow> | null = listing;
    for (let round = 0; !Object.isNull(current) && round < Resources.processTreeFreezeRounds; round++) {
      tree = ProcessTree.treeOf(current, tree);
      const found = ProcessTree.listed(current, tree).filter(t => tried.get(t.id) !== t.start);
      if (found.length === 0)
        break;
      for (const listed of found) {
        tried.set(listed.id, listed.start);
        if (this.signal(listed.id, Resources.stopSignal))
          frozen.set(listed.id, listed.start);
      }
      current = await this.run().catch(() => null);
    }
    return frozen;
  }

  private async endOnWindows(listing: ReadonlyMap<number, ProcessListRow>, known: ReadonlyMap<number, number>,
    stop: StopSession): Promise<boolean> {
    let tree = new Map(known);
    let current: ReadonlyMap<number, ProcessListRow> = listing;
    for (let round = 1; round <= Resources.processTreeFreezeRounds; round++) {
      tree = ProcessTree.treeOf(current, tree);
      const found = ProcessTree.listed(current, tree);
      if (found.length === 0)
        return true;
      try {
        current = await this.run(Resources.formatProcessEndScript(found.map(t => t.id), found.map(t => t.start)), Resources.psProcessListArguments, stop);
      }
      catch (error: unknown) {
        this.log?.write(Resources.formatTreeEndRoundFailed(round, error instanceof Error ? error.name : typeof error));
        return false;
      }
    }
    const left = ProcessTree.listed(current, ProcessTree.treeOf(current, tree));
    if (left.length > 0)
      this.log?.write(Resources.formatTreeLeftListed(left));
    return left.length === 0;
  }

  private async run(endScript: string | null = null, listArguments: readonly string[] = Resources.psProcessListArguments,
    stop: StopSession = new StopSession(null)): Promise<ReadonlyMap<number, ProcessListRow>> {
    const windows = this.platform === Resources.windowsPlatform;
    if (!windows && this.runner.isPaused)
      return this.listUnstartedAsync(listArguments === Resources.psProcessGroupArguments);
    const script = endScript ?? Resources.powershellProcessListScript;
    const fresh = async (timeout: number): Promise<string> => {
      const environment = { ...this.environment, ...Resources.processListEnvironment };
      if (!windows)
        return (await this.runner.run(new ProcessCommand(Resources.psExecutable, listArguments), environment, timeout)).stdout;
      return this.timed(stop, Resources.newPowershellSource, () => this.runner.run(new ProcessCommand(Resources.powershellExecutable,
        [...Resources.powershellCommandArguments, Resources.powershellStartedScript + script]), environment, timeout));
    };
    const session = stop.session;
    const limit = Math.min(Resources.powershellSessionAnswerLimit, Math.floor(this.timeout / 2));
    const stdout = windows && !Object.isNull(session) ? await this.timed(stop, Resources.keptPowershellSource,
      () => session.run(script, limit).then(t => new CommandResult(0, null, t, String.empty, false))).catch(async () => {
      stop.leave();
      return fresh(this.timeout - limit);
    }) : await fresh(this.timeout);
    for (const skipped of stdout.matchAll(Resources.processSkippedPattern))
      this.log?.write(Resources.formatTreeKillSkipped(Number(skipped[1]), String(skipped[2])));
    return new Map([...stdout.matchAll(Resources.processParentPattern)]
      .map(t => [Number(t[1]), new ProcessListRow(Number(t[2]), windows ? Number(t[3]) : Date.parse(String(t[3])))]));
  }

  private async listUnstartedAsync(byGroup: boolean): Promise<ReadonlyMap<number, ProcessListRow>> {
    return new Map([...await this.contextTree.listAsync()]
      .map(t => [t.processId, new ProcessListRow(byGroup ? Number(t.groupId) : t.parentId, Math.floor(t.startTime / 1000) * 1000)]));
  }

  private async timed(stop: StopSession, source: string, work: () => Promise<CommandResult>): Promise<string> {
    const started = this.timer.now();
    try {
      const result = await work();
      const milliseconds = this.timer.now() - started;
      const phases = ProcessTree.phasesOf(source, result.stdout);
      if (result.timedOut)
        this.log?.write(Resources.formatTreeListingFailed(source, milliseconds, Resources.listingTimedOut, phases));
      else
        stop.listings.push(Resources.formatTreeListing(source, milliseconds, phases));
      return result.stdout;
    }
    catch (error: unknown) {
      this.log?.write(Resources.formatTreeListingFailed(source, this.timer.now() - started, error instanceof Error ? error.name : typeof error));
      throw error;
    }
  }

  private writeTimes(stop: StopSession, started: number, unfinished: boolean): void {
    const took = this.timer.now() - started;
    if (stop.listings.length > 0 && (unfinished || took > Resources.processTreeSlowEnd))
      this.log?.write(Resources.formatTreeEndTimes(took, stop.listings));
  }

  private signal(processId: number, signal: NodeJS.Signals | 0): boolean {
    try {
      this.kill(processId, signal);
      return true;
    }
    catch {
      return false;
    }
  }

  private static phasesOf(source: string, stdout: string): string {
    const started = source === Resources.newPowershellSource ? ProcessTree.phaseOf(stdout, Resources.processStartedPattern) : undefined;

    return Resources.formatListingPhases(started, ProcessTree.phaseOf(stdout, Resources.processSessionPattern),
      ProcessTree.phaseOf(stdout, Resources.processQueriedPattern));
  }

  private static phaseOf(stdout: string, pattern: RegExp): number | null {
    const found = pattern.exec(stdout)?.[1];

    return Object.isUndefined(found) ? null : Number(found);
  }

  private static treeOf(listing: ReadonlyMap<number, ProcessListRow>, known: ReadonlyMap<number, number>): Map<number, number> {
    const tree = new Map(known);
    for (const [id, started] of tree) {
      const listed = listing.get(id);
      if (!Object.isUndefined(listed) && listed.start !== started)
        continue;
      for (const [child, entry] of listing)
        if (entry.parent === id && entry.start >= started)
          tree.set(child, entry.start);
    }
    return tree;
  }

  private static listed(listing: ReadonlyMap<number, ProcessListRow>, tree: ReadonlyMap<number, number>): ListedProcess[] {
    return [...tree].filter(([id, started]) => listing.get(id)?.start === started).map(([id, started]) => new ListedProcess(id, started));
  }

  private static under(listing: ReadonlyMap<number, ProcessListRow>, processId: number, id: number,
    roots: ReadonlySet<number>): boolean {
    for (let current = listing.get(id)?.parent; !Object.isUndefined(current) && current !== processId; current = listing.get(current)?.parent)
      if (roots.has(current))
        return true;
    return false;
  }

  private static descends(listing: ReadonlyMap<number, ProcessListRow>, processId: number, ancestorId: number): boolean {
    const seen = new Set<number>();
    for (let id = processId, entry = listing.get(id); !Object.isUndefined(entry) && !seen.has(id); id = entry.parent, entry = listing.get(id)) {
      seen.add(id);
      const parent = listing.get(entry.parent);
      if (Object.isUndefined(parent) || !(parent.start <= entry.start))
        return false;
      if (entry.parent === ancestorId)
        return true;
    }
    return false;
  }
}
