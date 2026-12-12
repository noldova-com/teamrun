/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createHash } from "node:crypto";

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { RemovedApiKeyDigest } from "@noldova/teamrun.core";

import { Resources } from "../resources.js";

export class SecretMask {
  private readonly length: number;
  private readonly rolling: number;
  private readonly digest: string;
  private readonly highest: number;
  private readonly shortest: number;
  private readonly heads: Map<number, string> = new Map();
  private readonly tails: Map<number, string> = new Map();

  public constructor(secret: string | RemovedApiKeyDigest) {
    if (secret instanceof RemovedApiKeyDigest) {
      this.length = secret.length;
      this.rolling = secret.rolling;
      this.digest = secret.digest;
      this.highest = SecretMask.highestOf(secret.length);
      this.shortest = secret.length;
      return;
    }
    ArgumentException.throwIfNullOrWhitespace(secret, Resources.valueParameterName);
    this.length = secret.length;
    this.rolling = SecretMask.rollingOf(secret, 0, secret.length);
    this.digest = SecretMask.digestOf(secret);
    this.highest = SecretMask.highestOf(secret.length);
    this.shortest = Math.max(1, Math.min(Resources.secretMaskShortestPiece, Math.ceil(secret.length / 2)));
    for (let size = this.shortest; size < secret.length; size++) {
      this.heads.set(size, SecretMask.digestOf(secret.slice(0, size)));
      this.tails.set(size, SecretMask.digestOf(secret.slice(secret.length - size)));
    }
  }

  public get shortestPiece(): number {
    return this.shortest;
  }

  public get secretLength(): number {
    return this.length;
  }

  public matches(other: SecretMask): boolean {
    return this.length === other.length && this.digest === other.digest;
  }

  public hide(text: string): string {
    let shown = String.empty;
    let kept = 0;
    for (const at of this.startsOf(text)) {
      shown += `${text.slice(kept, at)}${Resources.hiddenProcessSecret}`;
      kept = at + this.length;
    }
    shown += text.slice(kept);
    const head = this.headAtEnd(shown);
    if (head > 0)
      shown = `${shown.slice(0, shown.length - head)}${Resources.hiddenProcessSecret}`;
    const tail = this.tailAtStart(shown);
    return tail > 0 ? `${Resources.hiddenProcessSecret}${shown.slice(tail)}` : shown;
  }

  public startsOf(text: string): readonly number[] {
    const starts: number[] = [];
    if (text.length < this.length)
      return starts;
    let hash = SecretMask.rollingOf(text, 0, this.length);
    let at = 0;
    while (at + this.length <= text.length) {
      if (hash === this.rolling && SecretMask.digestOf(text.slice(at, at + this.length)) === this.digest) {
        starts.push(at);
        at += this.length;
        hash = at + this.length <= text.length ? SecretMask.rollingOf(text, at, this.length) : 0;
        continue;
      }
      if (at + this.length < text.length)
        hash = this.next(hash, text.charCodeAt(at), text.charCodeAt(at + this.length));
      at += 1;
    }
    return starts;
  }

  public headAtEnd(text: string): number {
    for (let size = Math.min(this.length - 1, text.length); size >= this.shortest; size--)
      if (SecretMask.digestOf(text.slice(text.length - size)) === this.heads.get(size))
        return size;
    return 0;
  }

  public tailAtStart(text: string): number {
    for (let size = Math.min(this.length - 1, text.length); size >= this.shortest; size--)
      if (SecretMask.digestOf(text.slice(0, size)) === this.tails.get(size))
        return size;
    return 0;
  }

  private next(hash: number, leaving: number, entering: number): number {
    const without = (hash - (leaving * this.highest) % Resources.secretMaskModulus + Resources.secretMaskModulus) % Resources.secretMaskModulus;
    return (without * Resources.secretMaskBase + entering) % Resources.secretMaskModulus;
  }

  private static highestOf(length: number): number {
    let highest = 1;
    for (let at = 1; at < length; at++)
      highest = (highest * Resources.secretMaskBase) % Resources.secretMaskModulus;
    return highest;
  }

  private static rollingOf(text: string, start: number, length: number): number {
    let hash = 0;
    for (let at = start; at < start + length; at++)
      hash = (hash * Resources.secretMaskBase + text.charCodeAt(at)) % Resources.secretMaskModulus;
    return hash;
  }

  private static digestOf(text: string): string {
    return createHash(Resources.sha256Algorithm).update(text).digest(Resources.hexEncoding);
  }
}
