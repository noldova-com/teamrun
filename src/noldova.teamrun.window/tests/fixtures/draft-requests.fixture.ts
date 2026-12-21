/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DraftReadParams, DraftSaveParams, MethodName } from "@noldova/teamrun.protocol";

import { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { SampleData } from "./sample-data.fixture";

export class DraftRequests {
  public static saved(context: FakeWindowPartContext): DraftSaveParams[] {
    return context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.DraftSave)).map(t => DraftSaveParams.fromJson(t.parameters));
  }

  public static read(context: FakeWindowPartContext): DraftReadParams[] {
    return context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.DraftRead)).map(t => DraftReadParams.fromJson(t.parameters));
  }

  public static answerSaves(context: FakeWindowPartContext): void {
    let revision = 0;
    context.answer(MethodName.DraftSave, t => SampleData.savedDraft(DraftSaveParams.fromJson(t), ++revision).toJson());
  }
}
