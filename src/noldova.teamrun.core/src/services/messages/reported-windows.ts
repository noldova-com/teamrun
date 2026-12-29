/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { DataRecord } from "@noldova/context.data";
import type { Message } from "@noldova/teamrun.protocol";

import { MessageQuery } from "../../models/message-query.js";
import { MessageReach } from "../../models/message-reach.js";
import { ReportedWindow } from "../../models/reported-window.js";
import { Resources } from "../../resources.js";
import { StepPace } from "../step-pace.js";
import type { MessageTable } from "./message-table.js";

export class ReportedWindows {
  private readonly table: MessageTable;
  private readonly saved: Map<string, ReportedWindow> = new Map();
  private readonly read: Map<string, Promise<ReportedWindow | null>> = new Map();

  public constructor(table: MessageTable) {
    this.table = table;
  }

  public note(message: Message): void {
    const provenance = message.provenance;
    const context = provenance?.usage?.context;
    if (Object.isNull(provenance) || Object.isNullOrUndefined(context))
      return;
    const { requested } = provenance;
    const window = new ReportedWindow(context.windowTokens, message.endedAt);
    const isOwn = Object.isNull(requested.contextWindow) && !provenance.resumedNativeSession;
    for (const key of [false, ...isOwn ? [true] : []].map(t => ReportedWindows.keyOf(requested.kind, requested.model, t)))
      this.saved.set(key, window.newestWith(this.saved.get(key) ?? null));
  }

  public findAsync(kind: string, model: string | null): Promise<number | null> {
    return this.newestAsync(kind, model, false);
  }

  public findOwnAsync(kind: string, model: string | null): Promise<number | null> {
    return this.newestAsync(kind, model, true);
  }

  private async newestAsync(kind: string, model: string | null, isOwn: boolean): Promise<number | null> {
    const key = ReportedWindows.keyOf(kind, model, isOwn);
    const read = await (this.read.get(key) ?? this.startReading(key, kind, model, isOwn));
    const newest = this.saved.get(key)?.newestWith(read) ?? read;
    return Object.isNull(newest) ? null : newest.tokens;
  }

  private startReading(key: string, kind: string, model: string | null, isOwn: boolean): Promise<ReportedWindow | null> {
    const reading = this.readAsync(kind, model, isOwn).catch((error: unknown) => {
      this.read.delete(key);
      throw error;
    });
    this.read.set(key, reading);
    return reading;
  }

  private async readAsync(kind: string, model: string | null, isOwn: boolean): Promise<ReportedWindow | null> {
    let before = Resources.maximumReplySequence;
    for (;;) {
      const records = await this.table.queryAsync(new MessageQuery(Resources.selectReportedWindows, [kind, model, isOwn ? 1 : 0, before], MessageReach.none));
      const [first, ...others] = records.flatMap(t => ReportedWindows.windowsOf(t));
      if (!Object.isUndefined(first))
        return others.reduce((newest, t) => newest.newestWith(t), first);
      const last = records.at(-1);
      if (Object.isUndefined(last))
        return null;
      before = last.readInteger(Resources.placeField);
      await StepPace.yieldAsync();
    }
  }

  private static windowsOf(record: DataRecord): readonly ReportedWindow[] {
    const tokens = record.readNullableInteger(Resources.windowTokensColumn);
    return Object.isNull(tokens) ? [] : [new ReportedWindow(tokens, record.readNullableString(Resources.endedAtColumn))];
  }

  private static keyOf(kind: string, model: string | null, isOwn: boolean): string {
    return JSON.stringify([kind, model, isOwn]);
  }
}
