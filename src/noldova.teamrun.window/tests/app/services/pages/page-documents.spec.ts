/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ContentPadding } from "@noldova/desktop.window";

import { CanvasDocumentComponent } from "../../../../src/app/components/pages/canvas-document/canvas-document.component";
import { PageDocumentComponent } from "../../../../src/app/components/pages/page-document/page-document.component";
import { PageDocuments } from "../../../../src/app/services/pages/page-documents";
import { Listed } from "../../../fixtures/listed.fixture";
import { PagesWindow, PagesWindowContext } from "../../../fixtures/pages-window.fixture";

describe("PageDocuments", () => {
  it("registers the page and canvas documents without the window's padding, loading each one's component when the window opens one", async () => {
    const context = new PagesWindowContext();

    PageDocuments.register(context);

    expect(context.documents.map(t => [t.name, t.padding])).toEqual([["teamrun.page", ContentPadding.None], ["teamrun.canvas", ContentPadding.None]]);
    expect(await Listed.at(context.documents, 0).loadComponent()).toBe(PageDocumentComponent);
    expect(await Listed.at(context.documents, 1).loadComponent()).toBe(CanvasDocumentComponent);
  });

  it("opens a page or a canvas a teammate shows in its own document named by it, once however often it registers, and ignores what isn't a page", () => {
    const context = new PagesWindowContext();
    PageDocuments.register(context);
    PageDocuments.register(context);

    context.emitModule("teamrun.pageShown", PagesWindow.page().toJson());
    context.emitModule("teamrun.pageShown", { ...PagesWindow.page().toJson(), id: "k1", kind: "Canvas" });
    context.emitModule("teamrun.pageShown", { id: PagesWindow.pageId });
    context.emitModule("teamrun.pageShown", null);

    expect(context.openedDocuments.map(t => [t.name, t.instance, t.title, t.options])).toEqual([
      ["teamrun.page", PagesWindow.pageId, "Onboarding options", { imageGlyph: "web_asset" }],
      ["teamrun.canvas", "k1", "Onboarding options", { imageGlyph: "dashboard" }]
    ]);
  });

  it("stops opening shown pages once released, and a second release does nothing", () => {
    const context = new PagesWindowContext();
    PageDocuments.register(context);

    PageDocuments.release(context);
    PageDocuments.release(context);
    context.emitModule("teamrun.pageShown", PagesWindow.page().toJson());

    expect([context.openedDocuments, context.events]).toEqual([[], []]);
  });

  it("opens a page by its id and title for a card that shows it", () => {
    const context = new PagesWindowContext();

    PageDocuments.open(context, PagesWindow.page(2, PagesWindow.sol));

    expect(context.openedDocuments.map(t => [t.name, t.instance, t.title, t.options]))
      .toEqual([["teamrun.page", PagesWindow.pageId, "Onboarding options", { imageGlyph: "web_asset" }]]);
  });
});
