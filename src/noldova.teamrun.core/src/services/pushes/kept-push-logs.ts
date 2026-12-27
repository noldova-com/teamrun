/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFile } from "node:fs/promises";

import "@noldova/context.core";

import { KeptPushLog } from "../../models/kept-push-log.js";
import type { PushLogFile } from "../../models/push-log-file.js";
import { PushLogLine } from "../../models/push-log-line.js";
import { Resources } from "../../resources.js";

export class KeptPushLogs {
  private readonly limit: number;
  private readonly countLimit: number;
  private readonly logs: Map<string, KeptPushLog> = new Map();
  private keptBytes: number = 0;

  public constructor(limit: number = Resources.keptPushLogsLimit, countLimit: number = Resources.keptPushLogsCount) {
    this.limit = limit;
    this.countLimit = countLimit;
  }

  public get bytes(): number {
    return this.keptBytes;
  }

  public get count(): number {
    return this.logs.size;
  }

  public async readAsync(file: PushLogFile): Promise<readonly PushLogLine[]> {
    const kept = this.logs.get(file.path);
    if (!Object.isUndefined(kept)) {
      if (kept.file.isSameAs(file))
        return kept.lines;
      this.forget(kept);
    }
    const bytes = await readFile(file.path);
    const read = new KeptPushLog(file, KeptPushLogs.linesOf(bytes.toString(Resources.utf8Encoding)));
    if (bytes.length === file.size && file.size > 0)
      this.keep(read);
    return read.lines;
  }

  private keep(log: KeptPushLog): void {
    this.logs.set(log.file.path, log);
    this.keptBytes += log.file.size;
    for (const oldest of this.logs.values()) {
      if (this.keptBytes <= this.limit && this.logs.size <= this.countLimit)
        return;
      this.forget(oldest);
    }
  }

  private forget(log: KeptPushLog): void {
    this.logs.delete(log.file.path);
    this.keptBytes -= log.file.size;
  }

  private static linesOf(text: string): readonly PushLogLine[] {
    const lines: PushLogLine[] = [];
    for (const line of text.split(Resources.lineSeparator)) {
      const match = Resources.pushLogPattern.exec(line);
      if (!Object.isNull(match))
        lines.push(new PushLogLine(String(match[2]), Number(match[3]), String(match[1])));
    }
    return lines;
  }
}
