/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { statSync } from "node:fs";
import { dirname, isAbsolute, resolve, sep } from "node:path";

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { DetailKind, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { ToolSpan } from "../../models/tool-span.js";
import type { TurnDetail } from "../../models/turn-detail.js";
import { Resources } from "../../resources.js";
import { CommandWrites } from "./command-writes.js";
import { ToolPaths } from "./tool-paths.js";

export class ToolWindows {
  private readonly open: Map<string, number> = new Map();
  private readonly ended: Set<string> = new Set();
  private readonly lasting: Set<string> = new Set();
  private readonly spans: ToolSpan[] = [];
  private readonly reports: JsonObject[] = [];
  private reportedKeys: readonly string[] | null = null;
  private unnamed: number = 0;

  public static of(spans: readonly ToolSpan[], reportedKeys: readonly string[]): ToolWindows {
    const windows = new ToolWindows();
    windows.spans.push(...spans);
    windows.reportedKeys = reportedKeys;
    return windows;
  }

  public get closed(): readonly ToolSpan[] {
    return [...this.spans];
  }

  public keysIn(root: string, paths: ToolPaths): readonly string[] {
    this.reportedKeys ??= this.reported(root, paths);
    return this.reportedKeys;
  }

  public note(detail: TurnDetail, at: number): void {
    const payload = ToolWindows.isJsonObject(detail.payload) ? detail.payload : null;
    const toolUseId = payload?.[ProtocolResources.toolUseIdField];
    if (!ToolWindows.isTool(detail, payload)) {
      if (Object.isString(toolUseId))
        this.end(toolUseId, at);
      return;
    }
    if (payload?.[ProtocolResources.readOnlyField] === true)
      return;
    if (!Object.isNull(payload)) {
      this.reports.push(payload);
      this.reportedKeys = null;
    }
    const key = Object.isString(toolUseId) ? toolUseId : detail.providerItemId ?? `${Resources.unnamedToolWindowPrefix}${this.unnamed++}`;
    this.start(key, at);
    if (ToolWindows.keepsRunning(payload))
      this.lasting.add(key);
    if (ToolWindows.hasEnded(payload))
      this.end(key, at);
  }

  public start(key: string, at: number): void {
    if (!this.open.has(key) && !this.ended.has(key))
      this.open.set(key, at);
  }

  public end(key: string, at: number): void {
    if (!this.lasting.has(key))
      this.stop(key, at);
  }

  public close(at: number): void {
    for (const key of [...this.open.keys()])
      this.stop(key, at);
  }

  public covers(path: string, root: string, paths: ToolPaths = new ToolPaths([root])): boolean {
    const key = ToolWindows.keyOf(path, paths);
    if (this.keysIn(root, paths).some(t => key === t || key.startsWith(`${t}${sep}`)))
      return true;
    const written = ToolWindows.writtenAt(path, root, paths);
    if (Object.isNull(written))
      return true;
    const slack = Resources.toolWindowSlackMilliseconds;
    return this.spans.some(t => written >= t.start - slack && written <= t.end + slack)
      || [...this.open.values()].some(t => written >= t - slack);
  }

  public isWrittenBy(path: string, root: string, paths: ToolPaths, at: number): boolean {
    const written = ToolWindows.writtenAt(path, root, paths);
    return !Object.isNull(written) && written <= at + Resources.fileClockSlackMilliseconds;
  }

  private reported(root: string, paths: ToolPaths): readonly string[] {
    const rootKey = ToolWindows.keyOf(root, paths);
    return this.reports.flatMap(t => {
      const files = t[ProtocolResources.filesField];
      const listed = Array.isArray(files) ? files.filter((u): u is string => Object.isString(u)).map(u => isAbsolute(u) ? u : resolve(root, u)) : [];
      return [...listed, ...CommandWrites.targetsOf(t, root).files].map(u => ToolWindows.keyOf(u, paths));
    }).filter(t => t !== rootKey && !rootKey.startsWith(`${t}${sep}`));
  }

  private static keyOf(path: string, paths: ToolPaths): string {
    return CommandWrites.folderKey(path, paths).toLowerCase();
  }

  private stop(key: string, at: number): void {
    const start = this.open.get(key);
    if (Object.isUndefined(start))
      return;
    this.open.delete(key);
    this.ended.add(key);
    this.spans.push(new ToolSpan(start, at));
  }

  public static isTool(detail: TurnDetail, payload: JsonObject | null): boolean {
    return detail.kind === DetailKind.Command || detail.kind === DetailKind.FileChange || Object.isString(payload?.[ProtocolResources.toolField]);
  }

  public static hasEnded(payload: JsonObject | null): boolean {
    if (Object.isNull(payload))
      return false;
    const status = payload[ProtocolResources.statusField];
    return (Object.isString(status) && Resources.endedToolStatuses.includes(status)) || Object.hasOwn(payload, ProtocolResources.outputField);
  }

  public static keepsRunning(payload: JsonObject | null): boolean {
    if (Object.isNull(payload))
      return false;
    const input = payload[ProtocolResources.inputField];
    return Object.isString(payload[Resources.terminalIdField])
      || (ToolWindows.isJsonObject(input) && input[Resources.runInBackgroundField] === true);
  }

  private static writtenAt(path: string, root: string, paths: ToolPaths): number | null {
    for (let current = path; ; current = dirname(current)) {
      const written = ToolWindows.changedAt(current, paths);
      if (!Object.isNull(written))
        return written;
      if (current === root || dirname(current) === current)
        return null;
    }
  }

  private static changedAt(path: string, paths: ToolPaths): number | null {
    const target = paths.reach(path);
    if (Object.isNull(target))
      return null;
    try {
      const stats = statSync(target, { throwIfNoEntry: false });
      return Object.isUndefined(stats) ? null : Math.max(stats.mtimeMs, stats.ctimeMs);
    }
    catch {
      return null;
    }
  }

  private static isJsonObject(value: JsonValue | undefined): value is JsonObject {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }
}
