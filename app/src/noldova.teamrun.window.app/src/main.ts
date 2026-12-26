/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { WindowApplication } from "@noldova/desktop.window/build";
import { provideCodeHighlightingWorker } from "@noldova/ui.components.angular/code-highlighting";
import { provideMarkdown } from "@noldova/ui.components.angular/markdown";

import { gallery } from "../../../_build/generated/gallery";
import { productAbout, productHideMacLayoutButton, productLayout, productName } from "../../../_build/generated/product";
import { moduleMenus, windowPartSources } from "../../../_build/generated/window-parts";

const git = await import("@noldova/git.window");
git.GitViewOptions.parts.set([git.GitPart.View, git.GitPart.History]);
git.GitViewOptions.showsInlineDiff.set(false);
await WindowApplication.startAsync({ productName, about: productAbout, layout: productLayout, hideMacLayoutButton: productHideMacLayoutButton, windowParts: windowPartSources,
  menus: moduleMenus, gallery,
  providers: [provideCodeHighlightingWorker(() => new Worker(new URL("./code-highlighting.worker", import.meta.url), { type: "module" })),
    provideMarkdown({ preload: true })] });
