/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ImageDataReader, Resources } from "@noldova/teamrun.providers";

@TestClass
export class ImageDataReaderTests {
  @TestMethod
  public namesTheTypeOfAnImagesBase64(): void {
    const named = ["iVBORw0KGgo=", "/9j/4A==", "R0lGODlh", "UklGRg==", "aGVsbG8="].map(t => ImageDataReader.mediaTypeOf(t));

    Assert.areEqual("image/png,image/jpeg,image/gif,image/webp,", named.join(","));
  }

  @TestMethod
  public namesNoTypeForDataThatIsMissingTooLongOrNotBase64(): void {
    const largest = "/9j/".padEnd(Resources.maximumImageDataLength, "A");

    const refused = [null, "", "=", `${largest}A`, "/9j/4A=A", "/9j/4A\n", "/9j/ 4A", "/9j/4A-_"].map(t => ImageDataReader.mediaTypeOf(t));

    Assert.areEqual("image/jpeg", ImageDataReader.mediaTypeOf(largest));
    Assert.isTrue(refused.every(t => Object.isNull(t)), JSON.stringify(refused));
  }

  @TestMethod
  public namesTheTypeOfTheLargestImageInAProcessWhoseEngineNoLongerOptimizesPatterns(): void {
    const script = `import { ImageDataReader, Resources } from "@noldova/teamrun.providers";
      process.stdout.write(String(ImageDataReader.mediaTypeOf("/9j/".padEnd(Resources.maximumImageDataLength, "A"))));`;

    const run = spawnSync(process.execPath, ["--no-regexp-optimization", "--input-type=module", "--eval", script],
      { cwd: fileURLToPath(new URL(".", import.meta.url)), encoding: "utf8" });

    Assert.areEqual("image/jpeg", run.stdout, run.stderr);
  }
}
