/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { TreeRowLook } from "../../../src/app/services/tree-row-look";

describe("TreeRowLook", () => {
  const probes: HTMLElement[] = [];
  const sizeOf = (token: string): number => {
    const probe = document.body.appendChild(document.createElement("div"));
    probes.push(probe);
    probe.style.height = `var(${token})`;
    return probe.getBoundingClientRect().height;
  };

  beforeEach(() => AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light));

  afterEach(() => {
    TreeRowLook.erase(document.body);
    for (const probe of probes.splice(0))
      probe.remove();
    AppearanceFixture.reset();
  });

  it("draws every tree row under the element 1.5rem high and 0.125rem apart over the kit's theme on the root, and the kit's own once erased", () => {
    const [height, gap] = [sizeOf("--nol-tree-row-height"), sizeOf("--nol-tree-row-gap")];
    TreeRowLook.paint(document.body);
    const painted = [sizeOf("--nol-tree-row-height"), sizeOf("--nol-tree-row-gap")];
    TreeRowLook.erase(document.body);

    expect([height, gap]).toEqual([26, 4]);
    expect(painted).toEqual([24, 2]);
    expect([sizeOf("--nol-tree-row-height"), sizeOf("--nol-tree-row-gap")]).toEqual([26, 4]);
    expect(document.body.getAttribute("style") ?? "").not.toContain("--nol-tree-row");
  });
});
