/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { CatalogRead } from "../../../src/app/models/catalog-read";
import { ModelCatalog } from "../../../src/app/models/model-catalog";

describe("CatalogRead", () => {
  it("applies the catalog it follows, unless it was released first", async () => {
    const applied: string[] = [];
    const catalog = Promise.resolve(new ModelCatalog([], 1, false));
    const kept = new CatalogRead(() => applied.push("kept"));
    const released = new CatalogRead(() => applied.push("released"));

    kept.follow(catalog);
    released.follow(catalog);
    released.release();
    await catalog;

    expect(applied).toEqual(["kept"]);
  });
});
