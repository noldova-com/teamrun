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

import type { ILightRow } from "../interfaces/i-light-row.js";
import { Resources } from "../resources.js";

export class CopiedLightRow implements ILightRow {
  public readonly id: string;
  public readonly sequence: number;
  public readonly isFolded: boolean;
  public readonly closesLine: boolean;
  public readonly mayBeLight: boolean;
  public readonly lacksCopy: boolean = false;
  public readonly isCopied: boolean = true;
  public readonly length: number;
  public readonly height: number;
  public readonly whole: DataRecord | null;
  private readonly record: DataRecord;

  public constructor(record: DataRecord, isAsked: boolean) {
    this.record = record;
    this.id = record.readString(Resources.idColumn);
    this.sequence = record.readInteger(Resources.sequenceColumn);
    this.isFolded = !isAsked && record.readInteger(Resources.isFoldedColumn) === 1;
    this.closesLine = !this.isFolded && record.readInteger(Resources.closesLineColumn) === 1;
    this.length = record.readInteger(Resources.lengthColumn);
    this.height = record.readInteger(Resources.heightColumn);
    this.mayBeLight = record.readInteger(Resources.isWholeColumn) === 0;
    this.whole = this.mayBeLight ? null : record;
  }

  public static isCopied(record: DataRecord): boolean {
    return !Object.isNull(record.readNullableInteger(Resources.heightColumn));
  }

  public lightRecord(): DataRecord {
    return this.record;
  }

  public lightOf(message: Message): Message {
    return message.withDetails(message.details, true).withFiles(message.files);
  }
}
