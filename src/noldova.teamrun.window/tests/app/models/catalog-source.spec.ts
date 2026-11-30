/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { CatalogSource } from "../../../src/app/models/catalog-source";

describe("CatalogSource", () => {
  it("keeps a catalog's kind and its provider, or none", () => {
    expect([new CatalogSource("codex", "a1"), new CatalogSource("claude", null)].map(t => [t.kind, t.providerId])).toEqual([["codex", "a1"], ["claude", null]]);
  });
});
