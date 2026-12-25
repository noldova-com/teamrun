/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";
import { provideMarkdown } from "@noldova/ui.components.angular/markdown";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import { DetailKind, MessageDetail, MessageStatus, ReplySummary } from "@noldova/teamrun.protocol";

import { EditedFilesComponent } from "../../../src/app/components/edited-files/edited-files.component";
import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { CopiedLinesService } from "../../../src/app/services/copied-lines.service";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("CopiedLinesService", () => {
  const edited = new MessageDetail(0, DetailKind.FileChange, "Edit: a.ts",
    { tool: "Edit", input: { file_path: "a.ts", old_string: "a", new_string: "b" } }, SampleData.timestamp);
  const { files } = ReplySummary.fromMessage(SampleData.withStatus(SampleData.reply, MessageStatus.Completed, [edited]));

  beforeEach(() => TestBed.configureTestingModule({
    providers: [{ provide: WindowPartTokens.context, useValue: SampleData.createContext() }, ChatStoreService.provider, CopiedLinesService, provideMarkdown()]
  }));

  it("reads a line without the inputs that another line of its kind was read with before it", () => {
    const lines = TestBed.inject(CopiedLinesService);
    const wordsOf = (inputs: ReadonlyMap<string, unknown>): readonly string[] => lines.of(EditedFilesComponent, inputs).map(t => t.text);
    const alone = wordsOf(new Map<string, unknown>([["edits", files]]));
    lines.release();
    const bare = wordsOf(new Map<string, unknown>([["edits", files], ["hasHeader", false]]));

    expect(wordsOf(new Map<string, unknown>([["edits", files]]))).toEqual(alone);
    expect(bare).toEqual(alone.slice(1));
  });
});
