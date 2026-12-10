/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ComponentFixture } from "@angular/core/testing";

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { DetailKind, MessageDetail } from "@noldova/teamrun.protocol";

import type { MemberSettingsLineComponent } from "../../src/app/components/member-settings-line/member-settings-line.component";
import type { MemberSettingsNote } from "../../src/app/models/member-settings-note";
import { PartReads } from "./part-reads.fixture";
import { SampleData } from "./sample-data.fixture";

export class MemberSettingsNotes {
  public static note(payload: JsonValue, kind: DetailKind = DetailKind.Note): MessageDetail {
    return new MessageDetail(0, kind, "Settings changed.", payload, SampleData.timestamp);
  }

  public static payload(fields: Readonly<Record<string, JsonValue>>): JsonValue {
    return { source: "memberSettings", ...fields };
  }

  public static async shownAsync(fixture: ComponentFixture<MemberSettingsLineComponent>, note: MemberSettingsNote): Promise<string | undefined> {
    fixture.componentRef.setInput("note", note);
    await fixture.whenStable();
    return PartReads.text(PartReads.elementOf(fixture.nativeElement), ".nol-teamrun-member-settings-text");
  }
}
