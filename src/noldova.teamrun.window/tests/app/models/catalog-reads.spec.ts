/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { CatalogReads } from "../../../src/app/models/catalog-reads";
import { ModelCatalog } from "../../../src/app/models/model-catalog";

describe("CatalogReads", () => {
  it("applies only a key's latest read, even when an earlier one answers after it", async () => {
    const reads = new CatalogReads();
    const older = new ModelCatalog([], 1, false);
    const newer = new ModelCatalog([], 2, false);
    let answerOlder: (catalog: ModelCatalog) => void = () => undefined;
    const first = new Promise<ModelCatalog>(resolve => { answerOlder = resolve; });
    const second = Promise.resolve(newer);
    const applied: number[] = [];

    reads.follow("codex", first, t => applied.push(t.fetchedAt));
    reads.follow("codex", second, t => applied.push(t.fetchedAt));
    await second;
    answerOlder(older);
    await first;

    expect(applied).toEqual([2]);
  });

  it("applies each key's own read", async () => {
    const reads = new CatalogReads();
    const codex = Promise.resolve(new ModelCatalog([], 1, false));
    const claude = Promise.resolve(new ModelCatalog([], 2, false));
    const applied: number[] = [];

    reads.follow("codex", codex, t => applied.push(t.fetchedAt));
    reads.follow("claude", claude, t => applied.push(t.fetchedAt));
    await Promise.all([codex, claude]);

    expect(applied).toEqual([1, 2]);
  });

  it("applies nothing that answers after its release, and follows reads again after one", async () => {
    const reads = new CatalogReads();
    const codex = Promise.resolve(new ModelCatalog([], 1, false));
    const claude = Promise.resolve(new ModelCatalog([], 2, false));
    const applied: number[] = [];

    reads.follow("codex", codex, t => applied.push(t.fetchedAt));
    reads.release();
    reads.follow("claude", claude, t => applied.push(t.fetchedAt));
    await Promise.all([codex, claude]);

    expect(applied).toEqual([2]);
  });
});
