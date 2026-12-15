/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { DraftState } from "@noldova/teamrun.protocol";

@TestClass
export class DraftStateTests {
  private static readonly json: object = {
    revision: 3,
    draft: { chatId: "conv-1", text: "Look", attachments: [], missing: [], revision: 3, updatedAt: "2026-12-14T20:00:00.000Z" },
    lastWrite: { id: "write-1", revision: 2, attachments: [] }
  };

  @TestMethod
  public roundTripsThroughJsonWithAndWithoutADraftAndAWrite(): void {
    for (const json of [DraftStateTests.json, { revision: 0, draft: null, lastWrite: null }])
      Assert.areEqual(JSON.stringify(json), JSON.stringify(DraftState.fromJson(json).toJson()));
  }

  @TestMethod
  public rejectsInvalidArguments(): void {
    for (const revision of [-1, 1.5])
      Assert.throws(() => new DraftState(revision, null, null), ArgumentException);
  }

  @TestMethod
  public rejectsInvalidValuesWithTheirPath(): void {
    Assert.areEqual("$.draft.text", Assert.throws(() => DraftState.fromJson({ revision: 1, draft: { chatId: "conv-1" }, lastWrite: null }), JsonException).path);
    Assert.areEqual("$.lastWrite.id", Assert.throws(() => DraftState.fromJson({ revision: 1, draft: null, lastWrite: {} }), JsonException).path);
  }
}
