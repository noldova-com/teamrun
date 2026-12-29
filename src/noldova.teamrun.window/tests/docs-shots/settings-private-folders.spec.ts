/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { WindowPartTokens } from "@noldova/desktop.window";
import { MethodName, PrivateFolder, PrivateFoldersPayload } from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { PrivateFoldersPageComponent } from "../../src/app/components/private-folders-page/private-folders-page.component";

describe("the Private folders page's docs shot", () => {
  const folderOf = (path: string): PrivateFolder => new PrivateFolder(path, path, [path]);
  let fixture: ComponentFixture<PrivateFoldersPageComponent>;

  afterEach(() => {
    fixture.destroy();
    AppearanceFixture.reset();
  });

  it.each([
    { name: "settings-private-folders", gone: [] },
    { name: "settings-private-folders-question", gone: ["/Users/sam/Documents/tax-2026"] }
  ])("shows $name in light and dark", async ({ name, gone }) => {
    const folders = ["/Users/sam/Pictures/family-photos", "/Users/sam/Documents/tax-2026", "/Volumes/Archive/health"].filter(t => !gone.some(u => u === t));
    const context = SampleData.createContext().answer(MethodName.PrivateFolderList, () => new PrivateFoldersPayload(true, folders.map(folderOf), gone.map(folderOf)).toJson());
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }] });
    fixture = TestBed.createComponent(PrivateFoldersPageComponent);
    const element = fixture.nativeElement as HTMLElement;
    element.style.width = "704px";
    element.style.padding = "16px";
    element.style.zoom = "2";
    element.style.backgroundColor = "var(--nol-panel)";
    fixture.autoDetectChanges();
    await Wait.until(() => expect(element.querySelectorAll("li")).toHaveLength(folders.length));
    await DocsShot.takeAsync(name, element);
  });
});
