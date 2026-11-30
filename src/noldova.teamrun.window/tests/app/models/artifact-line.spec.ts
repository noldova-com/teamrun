/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArtifactLine } from "../../../src/app/models/artifact-line";

describe("ArtifactLine", () => {
  it("keeps a line's icon and text", () => {
    const line = new ArtifactLine("description", "notes.md");

    expect([line.icon, line.text]).toEqual(["description", "notes.md"]);
  });
});
