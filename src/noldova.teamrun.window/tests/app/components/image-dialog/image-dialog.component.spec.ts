/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { DialogService, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";

import { ImageDialogComponent } from "../../../../src/app/components/image-dialog/image-dialog.component";
import { ImageViewerData } from "../../../../src/app/models/image-viewer-data";
import { ViewedImage } from "../../../../src/app/models/viewed-image";
import { ImageViewerService } from "../../../../src/app/services/image-viewer.service";
import { Resources } from "../../../../src/resources";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { ImagePixels } from "../../../fixtures/image-pixels.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("ImageDialogComponent", () => {
  const dialogName = "nol-teamrun-image-dialog";
  let context: FakeWindowPartContext;
  let opener: HTMLButtonElement;

  beforeEach(async () => {
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    context = SampleData.createContext();
    TestBed.configureTestingModule({});
    opener = document.createElement("button");
    opener.textContent = "Open";
    document.body.append(opener);
    opener.focus();
    const image = ViewedImage.fromData("photo.png", "c1", "photo.png", "image/png", ImagePixels.png(40, 30, "red"));
    ImageDialogComponent.open(TestBed.inject(DialogService), ImageViewerService.of(context), new ImageViewerData(image), opener);
    await Wait.until(() => expect(PartReads.text(document, `${dialogName} .nol-teamrun-image-viewer-name`)).toBe("photo.png"));
  });

  afterEach(() => {
    opener.remove();
    ImageViewerService.release(context);
    AppearanceFixture.reset();
  });

  it("shows the image in a dialog titled by the image's name, with room to be seen", () => {
    const name = PartReads.elementOf(document.querySelector(`${dialogName} .nol-teamrun-image-viewer-name`));
    const labelledBy = document.querySelector(`[aria-labelledby="${name.id}"]`);
    const viewer = PartReads.elementOf(document.querySelector(`${dialogName} nol-teamrun-image-viewer`)).getBoundingClientRect();

    expect([name.id.length > 0, labelledBy?.contains(name), viewer.width > 0, viewer.height > 0]).toEqual([true, true, true, true]);
  });

  it("closes from its close button and gives focus back to what opened it", async () => {
    PartReads.elementOf(document.querySelector(`${dialogName} ${Resources.imageCloseSelector}`)).click();
    await Wait.until(() => expect(document.querySelector(dialogName)).toBeNull());

    await Wait.until(() => expect(document.activeElement).toBe(opener));
  });

  it("puts the focus on its close button when it opens", async () => {
    await Wait.until(() => expect(document.activeElement?.matches(`${dialogName} ${Resources.imageCloseSelector}`)).toBe(true));
  });

  it("gives focus back to the element it was handed rather than the one focused as it opened", async () => {
    const target = document.createElement("button");
    target.textContent = "Image";
    document.body.append(target);
    PartReads.elementOf(document.querySelector(`${dialogName} ${Resources.imageCloseSelector}`)).click();
    await Wait.until(() => expect(document.activeElement).toBe(opener));
    const image = ViewedImage.fromData("plain.png", "c1", "plain.png", "image/png", ImagePixels.png(20, 10, "blue"));
    ImageDialogComponent.open(TestBed.inject(DialogService), ImageViewerService.of(context), new ImageViewerData(image), target);
    await Wait.until(() => expect(PartReads.text(document, `${dialogName} .nol-teamrun-image-viewer-name`)).toBe("plain.png"));

    PartReads.elementOf(document.querySelector(`${dialogName} ${Resources.imageCloseSelector}`)).click();
    await Wait.until(() => expect(document.querySelector(dialogName)).toBeNull());

    await Wait.until(() => expect(document.activeElement).toBe(target));
    target.remove();
  });

  it("closes without an element handed to it, leaving the focus on the one focused as it opened", async () => {
    PartReads.elementOf(document.querySelector(`${dialogName} ${Resources.imageCloseSelector}`)).click();
    await Wait.until(() => expect(document.activeElement).toBe(opener));
    const image = ViewedImage.fromData("plain.png", "c1", "plain.png", "image/png", ImagePixels.png(20, 10, "blue"));
    ImageDialogComponent.open(TestBed.inject(DialogService), ImageViewerService.of(context), new ImageViewerData(image), null);
    await Wait.until(() => expect(PartReads.text(document, `${dialogName} .nol-teamrun-image-viewer-name`)).toBe("plain.png"));

    PartReads.elementOf(document.querySelector(`${dialogName} ${Resources.imageCloseSelector}`)).click();
    await Wait.until(() => expect(document.querySelector(dialogName)).toBeNull());

    await Wait.until(() => expect(document.activeElement).toBe(opener));
  });
});
