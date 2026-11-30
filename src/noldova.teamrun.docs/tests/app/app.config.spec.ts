/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { LocationStrategy, TrailingSlashPathLocationStrategy } from "@angular/common";
import { ApplicationInitStatus } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { TitleStrategy } from "@angular/router";
import { ClipboardWriter, CodeBlockComponent } from "@noldova/ui.components.angular";

import { appConfig } from "../../src/app/app.config";
import { BrowserClipboardWriter } from "../../src/app/services/browser-clipboard-writer";
import { DocsTitleStrategy } from "../../src/app/services/docs-title-strategy";
import { VisitCounter } from "../../src/app/services/visit-counter";
import { DocsFixture } from "../fixtures/docs.fixture";

describe("appConfig", () => {
  it("gives the kit the browser's clipboard, and the site its trailing-slash links and each page's share tags", () => {
    expect(appConfig.providers).toContainEqual({ provide: ClipboardWriter, useClass: BrowserClipboardWriter });
    expect(appConfig.providers).toContainEqual({ provide: LocationStrategy, useClass: TrailingSlashPathLocationStrategy });
    expect(appConfig.providers).toContainEqual({ provide: TitleStrategy, useClass: DocsTitleStrategy });
  });

  it("starts counting visits once as the app starts", async () => {
    const start = vi.spyOn(VisitCounter.prototype, "start");
    try {
      TestBed.configureTestingModule({ providers: appConfig.providers });
      await TestBed.inject(ApplicationInitStatus).donePromise;

      expect(start).toHaveBeenCalledTimes(1);
    }
    finally {
      vi.restoreAllMocks();
    }
  });

  it("colors a code block with the kit's highlighter", async () => {
    TestBed.configureTestingModule({ providers: appConfig.providers });
    const fixture = TestBed.createComponent(CodeBlockComponent);
    fixture.componentRef.setInput("code", "const shown: boolean = true;");
    fixture.componentRef.setInput("language", "ts");
    await fixture.whenStable();
    const host = DocsFixture.host(fixture);

    await DocsFixture.untilAsync(() => expect(host.querySelector("pre code span[class^='nol-code-']:not(.nol-code-line)")).not.toBeNull());
  });
});
