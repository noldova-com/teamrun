/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { DatabaseSync } from "node:sqlite";

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import type { IStoredContentSource } from "../../interfaces/i-stored-content-source.js";
import type { PreparedContent } from "../../models/prepared-content.js";
import { Resources } from "../../resources.js";
import { DamagedSteps } from "./damaged-steps.js";
import { StoredValues } from "./stored-values.js";

export class BackupContents implements IStoredContentSource {
  private readonly database: DatabaseSync;
  private readonly tables: ReadonlySet<string>;
  private messageId: string | null = null;
  private whole: ReadonlyMap<string, JsonValue> = new Map();

  public constructor(database: DatabaseSync) {
    this.database = database;
    this.tables = new Set(database.prepare(Resources.selectTableNames).all().map(t => String(t[Resources.nameColumn])));
  }

  public hasStored(hash: string): boolean {
    return this.tables.has(Resources.messageContentsTable)
      && !Object.isUndefined(this.database.prepare(Resources.selectStoredContentId).get(hash));
  }

  public holds(messageId: string, hash: string): boolean {
    return this.hasStored(hash) || this.wholeOf(messageId).has(hash);
  }

  public read(messageId: string, hash: string): PreparedContent | null {
    const row = this.tables.has(Resources.messageContentsTable)
      ? this.database.prepare(Resources.selectMessageContentData).get(JSON.stringify([hash])) : undefined;
    const stored = Object.isUndefined(row) ? null : StoredValues.restored(hash, String(row[Resources.dataColumn]));
    const value = Object.isNull(stored) ? this.wholeOf(messageId).get(hash) : undefined;
    return Object.isUndefined(value) ? stored : StoredValues.packedOf(value);
  }

  public readStep(messageId: string, place: number): JsonValue | null {
    const json = String(this.database.prepare(Resources.selectOneMessageJson).get(messageId)?.[Resources.jsonColumn]);
    const status = StoredValues.fieldOf(StoredValues.messageOf(json), ProtocolResources.statusField);
    if (!Resources.endedMessageStatuses.some(t => t === status))
      return null;
    const open = this.tables.has(Resources.openReplyStepsTable) ? this.database.prepare(Resources.selectOneStepJson).get(messageId, place) : undefined;
    const [step] = Object.isUndefined(open) ? StoredValues.stepsOf(json).slice(place)
      : StoredValues.stepsOf(Resources.formatOnlyStep(String(open[Resources.jsonColumn])));
    if (Object.isUndefined(step))
      return null;
    const data = new Map<string, string>();
    for (const hash of StoredValues.contentsOf(step)) {
      const content = this.read(messageId, hash);
      if (!Object.isNull(content))
        data.set(hash, content.data);
    }
    return DamagedSteps.wholeOf(step, data);
  }

  public hasSameMessage(messageId: string, json: string): boolean {
    return this.database.prepare(Resources.selectOneMessageJson).get(messageId)?.[Resources.jsonColumn] === json;
  }

  private wholeOf(messageId: string): ReadonlyMap<string, JsonValue> {
    if (this.messageId !== messageId) {
      const rows = this.database.prepare(Resources.selectOneMessageJson).all(messageId);
      if (this.tables.has(Resources.openReplyStepsTable))
        rows.push(...this.database.prepare(Resources.selectStepJson).all(messageId));
      this.whole = StoredValues.wholeIn(rows.map(t => String(t[Resources.jsonColumn])));
      this.messageId = messageId;
    }
    return this.whole;
  }
}
