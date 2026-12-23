/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { DataRecord, type DataValue } from "@noldova/context.data";

import { Resources } from "../resources.js";

export class ExpandedRecord extends DataRecord {
  private readonly record: DataRecord;
  private readonly json: string;

  public constructor(record: DataRecord, json: string) {
    super(new Map());
    this.record = record;
    this.json = json;
  }

  public override hasField(name: string): boolean {
    return this.record.hasField(name);
  }

  public override readString(name: string): string {
    return name === Resources.jsonColumn ? this.json : this.record.readString(name);
  }

  public override readNullableString(name: string): string | null {
    return name === Resources.jsonColumn ? this.json : this.record.readNullableString(name);
  }

  public override readInteger(name: string): number {
    return this.record.readInteger(name);
  }

  public override readNullableInteger(name: string): number | null {
    return this.record.readNullableInteger(name);
  }

  public override readValue(name: string): DataValue {
    return name === Resources.jsonColumn ? this.json : this.record.readValue(name);
  }
}
