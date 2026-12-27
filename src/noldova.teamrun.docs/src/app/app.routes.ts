/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Routes } from "@angular/router";
import { SiteDocsPageComponent } from "@noldova/ui.components.angular/site/docs";

import { Resources } from "../resources";
import { DocsCatalog } from "./models/docs-catalog";

export const routes: Routes = DocsCatalog.pages.map(t => ({ path: t.path, component: SiteDocsPageComponent, title: Resources.formatPageTitle(t.title), data: { page: t, siteHref: Resources.siteLink } }));
