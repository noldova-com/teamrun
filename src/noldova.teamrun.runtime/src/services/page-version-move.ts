/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SqlConnection } from "@noldova/context.data.sql";
import { SpaceMove } from "@noldova/teamrun.core";

import type { Pages } from "./pages/pages.js";

export class PageVersionMove extends SpaceMove {
  private readonly pages: Pages;
  private place: number = 0;

  public constructor(connection: SqlConnection, pages: Pages) {
    super(connection);
    this.pages = pages;
  }

  public override async moveNextAsync(): Promise<boolean> {
    const place = await this.pages.packNextAsync(this.place, action => this.writeAsync(action));
    if (Object.isNull(place))
      return false;
    this.place = place;
    return true;
  }
}
