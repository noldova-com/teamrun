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

interface IStoringData {
  readonly services: string;
  readonly workFolder: string;
  readonly text: string;
}

interface ICompilerModule {
  readonly FilterCompiler: { compile(texts: unknown): Uint8Array };
}

interface IStoreModule {
  readonly FilterStore: new(readFolderAsync: () => Promise<string>) => { writeAsync(bytes: Uint8Array, updatedAt: number): Promise<unknown> };
}

const { services, workFolder, text }: IStoringData = workerData;
const { FilterCompiler }: ICompilerModule = await import(pathToFileURL(path.join(services, "filter-compiler.js")).href);
const { FilterStore }: IStoreModule = await import(pathToFileURL(path.join(services, "filter-store.js")).href);
const bytes = FilterCompiler.compile({ lists: [{ text, isTrusted: true }], scriptlets: JSON.stringify({ redirects: [], scriptlets: [] }) });
await new FilterStore(() => Promise.resolve(workFolder)).writeAsync(bytes, Date.now());
