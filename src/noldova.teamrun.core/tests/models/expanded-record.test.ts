/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DataRecord, type DataValue } from "@noldova/context.data";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ExpandedRecord, Resources } from "@noldova/teamrun.core";

@TestClass
export class ExpandedRecordTests {
  private static readonly record: ExpandedRecord = new ExpandedRecord(
    new DataRecord(new Map<string, DataValue>([[Resources.jsonColumn, "{\"kept\":true}"], ["count", 7], ["none", null], ["name", "row"]])),
    "{\"whole\":true}");

  @TestMethod
  public readsTheWholeJsonInPlaceOfTheKeptOne(): void {
    Assert.areEqual("{\"whole\":true}", ExpandedRecordTests.record.readString(Resources.jsonColumn));
    Assert.areEqual("{\"whole\":true}", ExpandedRecordTests.record.readNullableString(Resources.jsonColumn));
    Assert.areEqual("{\"whole\":true}", ExpandedRecordTests.record.readValue(Resources.jsonColumn));
  }

  @TestMethod
  public readsEveryOtherFieldFromTheRowItWraps(): void {
    const record = ExpandedRecordTests.record;

    Assert.areEqual(["row", "row", "row", 7, 7, null, null, true, false].join(), [record.readString("name"), record.readNullableString("name"),
      record.readValue("name"), record.readInteger("count"), record.readNullableInteger("count"), record.readNullableString("none"),
      record.readNullableInteger("none"), record.hasField("count"), record.hasField("missing")].join());
  }
}
