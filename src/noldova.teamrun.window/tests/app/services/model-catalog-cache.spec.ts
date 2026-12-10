/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { computed } from "@angular/core";

import { ProviderMode, ProviderModel, ProviderModelList } from "@noldova/teamrun.protocol";

import { ModelCatalogCache } from "../../../src/app/services/model-catalog-cache";
import { Resources } from "../../../src/resources";
import { DeferredResponse } from "../../fixtures/deferred-response.fixture";

describe("ModelCatalogCache", () => {
  const clock = (): number => 0;

  it("caches separately by kind and provider, refreshes explicitly, and expires on its own clock", async () => {
    let now = 0;
    const fetchModels = vi.fn(async (kind: string, provider: string | null, _refresh: boolean) =>
      new ProviderModelList([new ProviderModel(`${kind}/${provider}`, "Choice", "", [], true, null, null)], provider === "b" ? false : null));
    const cache = new ModelCatalogCache(fetchModels, () => now);

    expect((await cache.load("codex", "a")).models[0]?.id).toBe("codex/a");
    await cache.load("codex", "a");
    expect((await cache.load("codex", "b")).signedIn).toBe(false);
    expect((await cache.load("codex", "a")).signedIn).toBeNull();
    await cache.load("claude", "a");
    expect(fetchModels).toHaveBeenCalledTimes(3);
    await cache.load("codex", "a", true);
    expect(fetchModels).toHaveBeenCalledTimes(4);
    expect(fetchModels.mock.calls.map(t => t[2])).toEqual([false, false, false, true]);
    now = Resources.modelCatalogLifetime - 1;
    expect((await cache.load("codex", "a")).fetchedAt).toBe(0);
    expect(fetchModels).toHaveBeenCalledTimes(4);
    now = Resources.modelCatalogLifetime;
    expect((await cache.load("codex", "a")).fetchedAt).toBe(Resources.modelCatalogLifetime);
    expect(fetchModels).toHaveBeenCalledTimes(5);
  });

  it("asks again for each list it holds once they expire, still giving the one it holds until then, and keeps a list read afterwards", async () => {
    let calls = 0;
    const fetchModels = vi.fn(async (kind: string) => {
      calls += 1;
      return new ProviderModelList([new ProviderModel(`${kind}-${String(calls)}`, "One", "", [], true, null, null)], null);
    });
    const cache = new ModelCatalogCache(fetchModels, clock);
    await cache.load("codex", "a");
    await cache.load("claude", "a");

    cache.expire();
    const held = cache.loadedOf("codex", "a")?.models[0]?.id;
    const read = await Promise.all([cache.load("codex", "a"), cache.load("claude", "a")]);
    const again = await cache.load("codex", "a");

    expect([held, read.map(t => t.models[0]?.id), again.models[0]?.id, fetchModels.mock.calls.length])
      .toEqual(["codex-1", ["codex-3", "claude-4"], "codex-3", 4]);
  });

  it("asks again rather than joining a read that was out when the lists expired, and keeps the new answer when the old one comes after it", async () => {
    const answers: ((list: ProviderModelList) => void)[] = [];
    const fetchModels = vi.fn(() => new Promise<ProviderModelList>(resolve => answers.push(resolve)));
    const list = (id: string): ProviderModelList => new ProviderModelList([new ProviderModel(id, id, "", [], true, null, null)], null);
    const cache = new ModelCatalogCache(fetchModels, clock);
    const old = cache.load("codex", "a");

    cache.expire();
    const fresh = cache.load("codex", "a");
    answers[1]?.(list("new"));
    const shown = (await fresh).models[0]?.id;
    answers[0]?.(list("old"));
    const late = (await old).models[0]?.id;

    expect([fetchModels.mock.calls.length, shown, late, cache.loadedOf("codex", "a")?.models[0]?.id, (await cache.load("codex", "a")).models[0]?.id])
      .toEqual([2, "new", "old", "new", "new"]);
  });

  it("keeps a list for each folder apart, and asks for it with its folder", async () => {
    const fetchModels = vi
      .fn((_kind: string, _providerId: string | null, _refresh: boolean, _workingDirectory: string | null) => Promise.resolve(new ProviderModelList([], null)));
    const cache = new ModelCatalogCache(fetchModels, () => 0);

    await cache.load("codex", "a", false, "/one");
    await cache.load("codex", "a", false, "/two");
    await cache.load("codex", "a");
    await cache.load("codex", "a", false, "/one");

    expect(fetchModels.mock.calls.map(t => t[3])).toEqual(["/one", "/two", null]);
  });

  it("gives a catalog already loaded without its folder, reading it again once another loads, and never lists models itself", async () => {
    const fetchModels = vi.fn(async (kind: string) => new ProviderModelList([new ProviderModel(`${kind}-1`, "One", "", [], true, null, null)], null));
    const cache = new ModelCatalogCache(fetchModels, clock);
    const shown = computed(() => cache.loadedOf("codex", "a")?.models[0]?.id ?? null);

    const before = shown();
    await cache.load("codex", "a", false, "/one");
    const inFolder = shown();
    await cache.load("codex", "a");

    expect([before, inFolder, shown(), cache.loadedOf("codex", "b"), fetchModels.mock.calls.length]).toEqual([null, null, "codex-1", undefined, 2]);
  });

  it("carries a list that came back empty into its catalog", async () => {
    const cache = new ModelCatalogCache(async () => new ProviderModelList([], true, true), () => 1);

    const catalog = await cache.load("copilot", "a");

    expect([catalog.empty, catalog.failed, catalog.signedIn, catalog.models.length]).toEqual([true, false, true, 0]);
  });

  it("carries a list that awaits the provider's first turn into its catalog, and lists again at the next load until one names the models", async () => {
    const fetchModels = vi.fn(async (_kind: string, _provider: string | null, _refresh: boolean): Promise<ProviderModelList> =>
      new ProviderModelList([], true, false, null, true));
    const cache = new ModelCatalogCache(fetchModels, () => 1);

    const awaiting = await cache.load("antigravity", "a");
    fetchModels.mockResolvedValue(new ProviderModelList([new ProviderModel("gemini-pro", "Gemini Pro", "", [], true, null, true)], true));
    const listed = await cache.load("antigravity", "a");
    await cache.load("antigravity", "a");

    expect([awaiting.awaitsTurn, awaiting.unlisted, awaiting.failed, awaiting.signedIn]).toEqual([true, false, false, true]);
    expect(listed.models.map(t => t.id)).toEqual(["gemini-pro"]);
    expect(listed.awaitsTurn).toBe(false);
    expect(fetchModels).toHaveBeenCalledTimes(2);
    expect(fetchModels.mock.calls.map(t => t[2])).toEqual([false, false]);
  });

  it("carries the plan that limits the models into its catalog", async () => {
    const cache = new ModelCatalogCache(async () => new ProviderModelList([], true, false, "Copilot Free"), () => 1);

    const catalog = await cache.load("copilot", "a");

    expect([catalog.planName, catalog.unlisted, catalog.failed]).toEqual(["Copilot Free", false, false]);
  });

  it("carries the provider's modes, its default mode and whether its default takes the listed levels into its catalog", async () => {
    const modes = [new ProviderMode("auto", "Default"), new ProviderMode("full-access", "Full Access", null, true)];
    const cache = new ModelCatalogCache(async () => new ProviderModelList([], true, false, null, false, modes, "auto", true), () => 1);

    const catalog = await cache.load("codex", "a");

    expect([catalog.modes.map(t => t.id), catalog.defaultMode, catalog.defaultTakesListedEfforts]).toEqual([["auto", "full-access"], "auto", true]);
  });

  it("carries the provider's plan mode into its catalog, and keeps it after a refresh fails", async () => {
    const fetchModels = vi.fn(async (): Promise<ProviderModelList> => new ProviderModelList([], true, false, null, false,
      [new ProviderMode("auto", "Default"), new ProviderMode("plan", "Plan", null, false, true)], "auto", false, "plan"));
    const cache = new ModelCatalogCache(fetchModels, clock);
    const original = await cache.load("claude", null);
    fetchModels.mockRejectedValue(new Error("offline"));

    const failed = await cache.load("claude", null, true);
    const other = await cache.load("claude", "other");

    expect([original.planMode, failed.failed, failed.planMode, other.planMode]).toEqual(["plan", true, "plan", null]);
  });

  it("keeps the previous catalog of a provider after a refresh fails", async () => {
    const fetchModels = vi.fn(async (): Promise<ProviderModelList> => new ProviderModelList([new ProviderModel("gpt-5", "GPT-5", "", [], true, null, true)], false, false,
      null, false, [new ProviderMode("auto", "Default")], "auto", true));
    const cache = new ModelCatalogCache(fetchModels, clock);
    const original = await cache.load("codex", null);
    fetchModels.mockRejectedValue(new Error("offline"));

    const failed = await cache.load("codex", null, true);
    const other = await cache.load("codex", "other");

    expect(failed.failed).toBe(true);
    expect(failed.models).toEqual(original.models);
    expect(original.signedIn).toBe(false);
    expect(failed.signedIn).toBeNull();
    expect([failed.modes, failed.defaultMode, failed.defaultTakesListedEfforts]).toEqual([original.modes, "auto", true]);
    expect(other.failed).toBe(true);
    expect([other.models, other.modes, other.defaultMode, other.defaultTakesListedEfforts]).toEqual([[], [], null, false]);
  });

  it("reads a list again at the next load after a read failed, instead of keeping the failure as fresh, and keeps the list a later read gives", async () => {
    const fetchModels = vi.fn(async (_kind: string, _provider: string | null, _refresh: boolean): Promise<ProviderModelList> => {
      throw new Error("offline");
    });
    const cache = new ModelCatalogCache(fetchModels, clock);

    const failed = await cache.load("codex", "a");
    fetchModels.mockResolvedValue(new ProviderModelList([new ProviderModel("gpt-5", "GPT-5", "", [], true, null, true)], true));
    const read = await cache.load("codex", "a");
    const kept = await cache.load("codex", "a");

    expect([failed.failed, read.failed, kept.failed]).toEqual([true, false, false]);
    expect(kept.models.map(t => t.id)).toEqual(["gpt-5"]);
    expect(fetchModels).toHaveBeenCalledTimes(2);
    expect(fetchModels.mock.calls.map(t => t[2])).toEqual([false, false]);
  });

  it("coalesces requests and bounds pending requests and kept catalogs", async () => {
    const held = new DeferredResponse();
    const fetchModels = vi.fn(async (): Promise<ProviderModelList> => {
      await held.promise;
      return new ProviderModelList([], null);
    });
    const cache = new ModelCatalogCache(fetchModels, clock);
    const first = cache.load("codex", "0");
    expect(cache.load("codex", "0", true)).toBe(first);
    const requests = [first];
    for (let index = 1; index < Resources.maximumModelCatalogs; index++)
      requests.push(cache.load("codex", String(index)));

    expect((await cache.load("codex", "overflow")).failed).toBe(true);
    expect(fetchModels).toHaveBeenCalledTimes(Resources.maximumModelCatalogs);
    held.resolve(null);
    await Promise.all(requests);
    await cache.load("codex", "overflow");
    await cache.load("codex", "0");
    expect(fetchModels).toHaveBeenCalledTimes(Resources.maximumModelCatalogs + 2);
  });
});
