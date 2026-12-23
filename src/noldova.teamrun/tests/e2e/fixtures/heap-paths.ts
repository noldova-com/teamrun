/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonReader } from "@noldova/context.json";

export class HeapPaths {
  private static readonly NAME_LENGTH: number = 80;
  private static readonly NONE: number = -1;
  private static readonly NUMBERED: readonly string[] = ["element", "hidden"];
  private static readonly WEAK: string = "weak";

  private readonly edgeFields: readonly string[];
  private readonly edges: readonly number[];
  private readonly edgeTypes: readonly unknown[];
  private readonly nodeFields: readonly string[];
  private readonly nodes: readonly number[];
  private readonly strings: readonly string[];
  private readonly holders: Int32Array;
  private readonly links: Int32Array;

  public constructor(heap: JsonReader) {
    const meta = heap.readObject("snapshot").readObject("meta");
    const kinds = meta.readValue("edge_types");
    const types: unknown = Array.isArray(kinds) ? kinds[0] : null;
    if (!Array.isArray(types) || !types.includes(HeapPaths.WEAK))
      throw new Error("The heap snapshot names no type for its weak edges.");
    this.edgeTypes = types;
    this.edgeFields = meta.readStringArray("edge_fields");
    this.nodeFields = meta.readStringArray("node_fields");
    this.edges = heap.readNumberArray("edges");
    this.nodes = heap.readNumberArray("nodes");
    this.strings = heap.readStringArray("strings");
    this.holders = new Int32Array(this.nodes.length / this.nodeFields.length).fill(HeapPaths.NONE);
    this.links = new Int32Array(this.holders.length).fill(HeapPaths.NONE);
    this.follow();
  }

  public pathTo(start: number): string {
    const steps: string[] = [];
    let node = start / this.nodeFields.length;
    while (node > 0) {
      const holder = Number(this.holders[node]);
      if (holder === HeapPaths.NONE)
        return "nothing holds it but weak references";
      steps.unshift(`${this.nameOf(holder)} [${this.linkOf(Number(this.links[node]))}]`);
      node = holder;
    }
    return steps.join(" > ");
  }

  private follow(): void {
    const firsts = this.firstEdges();
    const type = this.edgeFields.indexOf("type");
    const to = this.edgeFields.indexOf("to_node");
    const weak = this.edgeTypes.indexOf(HeapPaths.WEAK);
    const queue = [0];
    for (const node of queue)
      for (let edge = Number(firsts[node]); edge < Number(firsts[node + 1]); edge += this.edgeFields.length) {
        const target = Number(this.edges[edge + to]) / this.nodeFields.length;
        if (target === 0 || this.edges[edge + type] === weak || this.holders[target] !== HeapPaths.NONE || this.isWeakMapEntry(node, edge))
          continue;
        this.holders[target] = node;
        this.links[target] = edge;
        queue.push(target);
      }
  }

  private firstEdges(): Int32Array {
    const count = this.nodeFields.indexOf("edge_count");
    const firsts = new Int32Array(this.holders.length + 1);
    for (let node = 0; node < this.holders.length; node++)
      firsts[node + 1] = Number(firsts[node]) + Number(this.nodes[node * this.nodeFields.length + count]) * this.edgeFields.length;
    return firsts;
  }

  private isWeakMapEntry(node: number, edge: number): boolean {
    const id = Number(this.nodes[node * this.nodeFields.length + this.nodeFields.indexOf("id")]);
    return this.linkOf(edge).endsWith(`pair in WeakMap (table @${id})`);
  }

  private nameOf(node: number): string {
    const name = String(this.strings[Number(this.nodes[node * this.nodeFields.length + this.nodeFields.indexOf("name")])]);
    return name.slice(0, HeapPaths.NAME_LENGTH);
  }

  private linkOf(edge: number): string {
    const name = Number(this.edges[edge + this.edgeFields.indexOf("name_or_index")]);
    const type = this.edgeTypes[Number(this.edges[edge + this.edgeFields.indexOf("type")])];
    return HeapPaths.NUMBERED.some(t => t === type) ? String(name) : String(this.strings[name]);
  }
}
