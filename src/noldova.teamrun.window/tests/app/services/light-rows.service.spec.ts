/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";
import "@noldova/context.core";
import { MarkdownLightText, MarkdownViewComponent, provideMarkdown } from "@noldova/ui.components.angular/markdown";

import { MarkdownWait } from "../../fixtures/markdown-wait.fixture";
import { ShellRow } from "../../fixtures/shell-row.fixture";
import { Wait } from "../../fixtures/wait.fixture";
import { LightRowsService } from "../../../src/app/services/light-rows.service";

describe("LightRowsService", () => {
  it("copies a full row only once it is laid out, since its room is measured from it", async () => {
    const row = new ShellRow(`${ShellRow.header()}${ShellRow.label}${ShellRow.text}`);
    TestBed.configureTestingModule({ providers: [provideMarkdown(), LightRowsService] });
    const rows = TestBed.inject(LightRowsService);
    const look = ShellRow.look();
    const view = TestBed.createComponent(MarkdownViewComponent);
    view.componentRef.setInput("text", look.text);
    view.autoDetectChanges();
    try {
      await Wait.until(() => expect(TestBed.inject(MarkdownLightText).draw(look.text, look.options)).not.toBeNull(), MarkdownWait.coldImport);
      const leave = rows.offer(row.model(false));
      const early = rows.draw(look, "label-2", []);
      leave();
      rows.offer(row.model(true));

      expect(early).toBeNull();
      expect(rows.draw(ShellRow.look("worked for 6s"), "label-2", [])?.querySelector(".name-text")?.textContent).toBe("worked for 6s");
    }
    finally {
      row.remove();
    }
  });
});
