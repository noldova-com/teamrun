/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import type { Page } from "playwright/test";

import { HeapPaths } from "./heap-paths.ts";

export class HeapTexts {
  private static readonly COLLECTIONS: number = 3;
  private static readonly LONG_TEXT: number = 1_000;
  private static readonly TEXT_TYPE: string = "string";

  private readonly held: ReadonlyMap<string, readonly number[]>;
  private readonly heap: JsonReader;

  private constructor(heap: JsonReader, held: ReadonlyMap<string, readonly number[]>) {
    this.heap = heap;
    this.held = held;
  }

  public static async readAsync(page: Page, name: RegExp): Promise<HeapTexts> {
    const session = await page.context().newCDPSession(page);
    for (let index = 0; index < HeapTexts.COLLECTIONS; index++)
      await session.send("HeapProfiler.collectGarbage");
    const chunks: string[] = [];
    session.on("HeapProfiler.addHeapSnapshotChunk", t => {
      chunks.push(t.chunk);
    });
    await session.send("HeapProfiler.takeHeapSnapshot", { reportProgress: false });
    await session.detach();
    return HeapTexts.of(JsonReader.parse(chunks.join("")), name);
  }

  public get names(): readonly string[] {
    return [...this.held.keys()].toSorted();
  }

  public copiesOf(name: string): readonly number[] {
    return this.held.get(name) ?? [];
  }

  public withHolders(message: string, names: readonly string[]): string {
    const name = names[0];
    if (Object.isUndefined(name))
      return message;
    const paths = new HeapPaths(this.heap);
    return [`${message}; what holds ${name}:`, ...this.copiesOf(name).map(t => paths.pathTo(t))].join("\n");
  }

  private static of(heap: JsonReader, name: RegExp): HeapTexts {
    const meta = heap.readObject("snapshot").readObject("meta");
    const fields = meta.readStringArray("node_fields");
    const kinds = meta.readValue("node_types");
    const types: unknown = Array.isArray(kinds) ? kinds[0] : null;
    if (!Array.isArray(types) || !types.includes(HeapTexts.TEXT_TYPE))
      throw new Error("The heap snapshot names no type for its texts.");
    const text = types.indexOf(HeapTexts.TEXT_TYPE);
    const strings = heap.readStringArray("strings");
    const nodes = heap.readNumberArray("nodes");
    const held = new Map<string, readonly number[]>();
    for (let start = 0; start < nodes.length; start += fields.length) {
      const node = nodes.slice(start, start + fields.length);
      const size = Number(node[fields.indexOf("self_size")]);
      if (node[fields.indexOf("type")] !== text || size < HeapTexts.LONG_TEXT)
        continue;
      const found = name.exec(String(strings[Number(node[fields.indexOf("name")])]))?.[0];
      if (!Object.isUndefined(found))
        held.set(found, [...held.get(found) ?? [], start]);
    }
    return new HeapTexts(heap, held);
  }
}
