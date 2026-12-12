/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import { LinkMenuEvent } from "@noldova/ui.components.angular";

import { FileMenuComponent } from "../../../../src/app/components/file-menu/file-menu.component";
import { FolderShowLabel } from "../../../../src/app/models/folder-show-label";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { ImageViewerService } from "../../../../src/app/services/image-viewer.service";
import { ReplyLinksService } from "../../../../src/app/services/reply-links.service";
import { Resources } from "../../../../src/resources";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { RightClick } from "../../../fixtures/right-click.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("FileMenuComponent", () => {
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<FileMenuComponent>;
  let chip: HTMLElement;

  beforeEach(async () => {
    context = SampleData.createContext();
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, ChatStoreService.provider, ImageViewerService.provider,
      ReplyLinksService] });
    await Wait.until(() => expect(TestBed.inject(ChatStoreService).loaded()).toBe(true));
    fixture = TestBed.createComponent(FileMenuComponent);
    fixture.componentRef.setInput("message", SampleData.reply);
    fixture.componentRef.setInput("rootPath", "D:\\repo");
    fixture.autoDetectChanges();
    chip = document.createElement("a");
    document.body.append(chip);
  });

  afterEach(() => {
    chip.remove();
    fixture.destroy();
    ChatStoreService.release(context);
  });

  function clickOn(target: EventTarget): MouseEvent {
    const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2, clientX: 4, clientY: 4 });
    target.dispatchEvent(event);
    return event;
  }

  it("opens on a file's chip with Open and the system's folder item", async () => {
    fixture.componentInstance.open(new LinkMenuEvent("documents/ARCHITECTURE.md", clickOn(chip), true));

    await Wait.until(() => expect(RightClick.menuRows()).toEqual([Resources.fileMenuOpenLabel, FolderShowLabel.of(navigator.platform)]));
  });

  it("opens and shows the decoded file for a link with an encoded space and for a local file URL", async () => {
    const chooseAsync = async (url: string, item: string): Promise<void> => {
      fixture.componentInstance.open(new LinkMenuEvent(url, clickOn(chip), true));
      await Wait.until(() => expect(RightClick.menuRows()).toHaveLength(2));
      Required.of(document.querySelector<HTMLElement>(item)).click();
      await Wait.until(() => expect(RightClick.menuRows()).toEqual([]));
    };

    for (const url of ["docs/My%20Plan.md", "file:///D:/notes/Read%20me.md"]) {
      await chooseAsync(url, ".nol-teamrun-file-menu-open");
      await chooseAsync(url, ".nol-teamrun-file-menu-show");
    }

    await Wait.until(() => expect([context.openedFiles, context.shownInFolder]).toEqual([["D:\\repo\\docs/My Plan.md", "D:/notes/Read me.md"],
      ["D:\\repo\\docs/My Plan.md", "D:/notes/Read me.md"]]));
  });

  it("stays shut for a plain link, a chat without a folder, a click on no element, and a link that names no file", async () => {
    fixture.componentInstance.open(new LinkMenuEvent("documents/ARCHITECTURE.md", clickOn(chip), false));
    fixture.componentInstance.open(new LinkMenuEvent("documents/ARCHITECTURE.md", clickOn(window), true));
    fixture.componentInstance.open(new LinkMenuEvent("https://example.com/a.md", clickOn(chip), true));
    fixture.componentInstance.open(new LinkMenuEvent("docs/%E0.md", clickOn(chip), true));
    fixture.componentRef.setInput("rootPath", null);
    fixture.componentInstance.open(new LinkMenuEvent("documents/ARCHITECTURE.md", clickOn(chip), true));
    await fixture.whenStable();

    expect(RightClick.menuRows()).toEqual([]);
  });
});
