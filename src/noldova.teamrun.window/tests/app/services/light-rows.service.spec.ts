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

import { HistoryView } from "../../fixtures/history-view.fixture";
import { MarkdownWait } from "../../fixtures/markdown-wait.fixture";
import { Required } from "../../fixtures/required.fixture";
import { ShellRow } from "../../fixtures/shell-row.fixture";
import { Wait } from "../../fixtures/wait.fixture";
import { LightRowsService } from "../../../src/app/services/light-rows.service";
import { Resources } from "../../../src/resources";

describe("LightRowsService", () => {
  let row: ShellRow;
  let rows: LightRowsService;

  beforeEach(async () => {
    row = new ShellRow(`${ShellRow.header()}${ShellRow.label}${ShellRow.text}`);
    TestBed.configureTestingModule({ providers: [provideMarkdown(), LightRowsService] });
    rows = TestBed.inject(LightRowsService);
    const look = ShellRow.look();
    const view = TestBed.createComponent(MarkdownViewComponent);
    view.componentRef.setInput("text", look.text);
    view.autoDetectChanges();
    await Wait.until(() => expect(TestBed.inject(MarkdownLightText).draw(Required.of(look.text), look.options)).not.toBeNull(), MarkdownWait.coldImport);
  });

  afterEach(() => row.remove());

  it("copies a full row only once it is laid out, since its room is measured from it, and searches for one once a frame", async () => {
    const look = ShellRow.look();
    const leave = rows.offer(row.model(false));
    const early = rows.draw(look, "label-2", []);
    leave();
    rows.offer(row.model(true));
    const inSameFrame = rows.draw(look, "label-2", []);
    await HistoryView.renderedFrameAsync();

    expect([early, inSameFrame]).toEqual([null, null]);
    expect(rows.draw(ShellRow.look("worked for 6s"), "label-2", [])?.querySelector(".name-text")?.textContent).toBe("worked for 6s");
  });

  it("draws from the copy of a row once that row has left the page", async () => {
    const leave = rows.offer(row.model(true));
    rows.draw(ShellRow.look(), "label-2", []);
    leave();
    row.remove();
    await HistoryView.renderedFrameAsync();

    expect(rows.draw(ShellRow.look("worked for 6s"), "label-2", [])?.querySelector(".name-text")?.textContent).toBe("worked for 6s");
  });

  it("keeps a fixed number of copies, drops the one drawn from longest ago first, and keeps none once its chat closes", async () => {
    const looks = Array.from({ length: Resources.lightCopyLimit + 1 }, (_, i) => ShellRow.look(ShellRow.name, null, `shape ${i}`));
    const leave = looks.slice(0, -1).map(t => rows.offer(row.model(true, t)));
    const first = rows.draw(Required.of(looks.at(0)), "label-2", []);
    leave.forEach(t => t());
    await HistoryView.renderedFrameAsync();
    const leaveLast = rows.offer(row.model(true, Required.of(looks.at(-1))));

    expect(first).not.toBeNull();
    expect(rows.draw(Required.of(looks.at(-1)), "label-2", [])).not.toBeNull();
    expect(looks.flatMap((t, i) => Object.isNull(rows.draw(t, "label-2", [])) ? [i] : [])).toEqual([1]);

    leaveLast();
    TestBed.resetTestingModule();

    expect(rows.draw(Required.of(looks.at(-1)), "label-2", [])).toBeNull();
  });

  it("keeps its copies while only the chat's height changes, and drops them with its width", async () => {
    const chat = document.createElement("div");
    chat.style.cssText = "width: 300px; height: 200px";
    document.body.append(chat);
    try {
      rows.watch(chat);
      await HistoryView.renderedFrameAsync();
      const leave = rows.offer(row.model(true));
      rows.draw(ShellRow.look(), "label-2", []);
      leave();
      chat.style.height = "100px";
      await HistoryView.renderedFrameAsync();
      const afterHeight = rows.draw(ShellRow.look(), "label-2", []);
      chat.style.width = "200px";
      await HistoryView.renderedFrameAsync();

      expect(afterHeight).not.toBeNull();
      expect(rows.draw(ShellRow.look(), "label-2", [])).toBeNull();
    }
    finally {
      chat.remove();
    }
  });

  for (const type of ["wheel", "pointerdown", "keydown"])
    it(`copies the rows on the page at a ${type} in the chat, before a scroll takes them away, and at none after the chat closed`, async () => {
      const chat = document.createElement("div");
      document.body.append(chat);
      try {
        rows.watch(chat);
        await HistoryView.renderedFrameAsync();
        const leave = rows.offer(row.model(true));
        chat.dispatchEvent(new Event(type));
        leave();
        row.remove();

        expect(rows.draw(ShellRow.look(), "label-2", [])).not.toBeNull();

        TestBed.resetTestingModule();
        await HistoryView.renderedFrameAsync();
        const model = row.model(true);
        const look = vi.spyOn(model, "look");
        rows.offer(model);
        chat.dispatchEvent(new Event(type));

        expect(look).not.toHaveBeenCalled();
      }
      finally {
        chat.remove();
      }
    });

  it("copies every shape on the page when it draws one, so the others can be drawn once their rows have left it", async () => {
    const first = ShellRow.look(ShellRow.name, null, "first");
    const second = ShellRow.look(ShellRow.name, null, "second");
    const leave = [first, second].map(t => rows.offer(row.model(true, t)));
    const drawn = rows.draw(first, "label-2", []);
    leave.forEach(t => t());
    row.remove();

    expect(drawn).not.toBeNull();
    expect(rows.draw(second, "label-3", [])).not.toBeNull();
  });
});
