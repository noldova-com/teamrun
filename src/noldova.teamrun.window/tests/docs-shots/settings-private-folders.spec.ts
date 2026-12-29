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
  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  let fixture: ComponentFixture<PrivateFoldersPageComponent>;

  const createAsync = async (listed: readonly string[], gone: readonly string[]): Promise<void> => {
    const context = SampleData.createContext()
      .answer(MethodName.PrivateFolderList, () => new PrivateFoldersPayload(true, listed.map(folderOf), gone.map(folderOf)).toJson());
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }] });
    fixture = TestBed.createComponent(PrivateFoldersPageComponent);
    const { style } = element();
    style.width = "704px";
    style.padding = "16px";
    style.zoom = "2";
    style.backgroundColor = "var(--nol-panel)";
    fixture.autoDetectChanges();
    await Wait.until(() => expect(element().querySelectorAll("li")).toHaveLength(listed.length));
  };

  afterEach(() => {
    fixture.destroy();
    AppearanceFixture.reset();
  });

  it("shows the folders on the list", async () => {
    await createAsync(["/Users/sam/Pictures/family-photos", "/Users/sam/Documents/tax-2026", "/Volumes/Archive/health"], []);
    await DocsShot.takeAsync("settings-private-folders", element());
  });

  it("asks about a folder that left the list", async () => {
    await createAsync(["/Users/sam/Pictures/family-photos", "/Volumes/Archive/health"], ["/Users/sam/Documents/tax-2026"]);
    await DocsShot.takeAsync("settings-private-folders-question", element());
  });
});
