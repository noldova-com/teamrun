/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { DataRecord, type DataValue } from "@noldova/context.data";
import type { JsonObject } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class ExpandedRecord extends DataRecord {
  public readonly value: JsonObject;
  private readonly record: DataRecord;
  private text: string | null = null;

  public constructor(record: DataRecord, value: JsonObject) {
    super(new Map());
    this.value = value;
    this.record = record;
  }

  private get json(): string {
    this.text ??= JSON.stringify(this.value);
    return this.text;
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
