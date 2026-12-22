/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from "node:path";
import { pathToFileURL } from "node:url";
import { workerData } from "node:worker_threads";

import type { IFilterCompiler } from "../interfaces/i-filter-compiler.ts";
import type { IFilterStore } from "../interfaces/i-filter-store.ts";
import type { StoredFiltersData } from "./stored-filters-data.ts";

interface ICompilerModule {
  readonly FilterCompiler: IFilterCompiler;
}

interface IStoreModule {
  readonly FilterStore: new(readFolderAsync: () => Promise<string>) => IFilterStore;
}

const { services, workFolder, text }: StoredFiltersData = workerData;
const { FilterCompiler }: ICompilerModule = await import(pathToFileURL(path.join(services, "filter-compiler.js")).href);
const { FilterStore }: IStoreModule = await import(pathToFileURL(path.join(services, "filter-store.js")).href);
const scriptlets = [{ name: "unused.js", aliases: [], body: "function unused() {}", dependencies: [] }];
const bytes = FilterCompiler.compile({ lists: [{ text, isTrusted: true }], scriptlets: JSON.stringify({ redirects: [], scriptlets }) });
await new FilterStore(() => Promise.resolve(workFolder)).writeAsync(bytes, Date.now());
