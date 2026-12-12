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

import { Resources } from "../resources.js";

export class SecretMask {
  private readonly length: number;
  private readonly rolling: number;
  private readonly digest: string;
  private readonly highest: number;

  public constructor(secret: string) {
    ArgumentException.throwIfNullOrWhitespace(secret, Resources.valueParameterName);
    this.length = secret.length;
    this.rolling = SecretMask.rollingOf(secret, 0, secret.length);
    this.digest = SecretMask.digestOf(secret);
    let highest = 1;
    for (let at = 1; at < secret.length; at++)
      highest = (highest * Resources.secretMaskBase) % Resources.secretMaskModulus;
    this.highest = highest;
  }

  public matches(other: SecretMask): boolean {
    return this.length === other.length && this.digest === other.digest;
  }

  public hide(text: string): string {
    if (text.length < this.length)
      return text;
    let shown = String.empty;
    let kept = 0;
    let hash = SecretMask.rollingOf(text, 0, this.length);
    let at = 0;
    while (at + this.length <= text.length) {
      if (hash === this.rolling && SecretMask.digestOf(text.slice(at, at + this.length)) === this.digest) {
        shown += `${text.slice(kept, at)}${Resources.hiddenProcessSecret}`;
        at += this.length;
        kept = at;
        hash = at + this.length <= text.length ? SecretMask.rollingOf(text, at, this.length) : 0;
        continue;
      }
      if (at + this.length < text.length)
        hash = this.next(hash, text.charCodeAt(at), text.charCodeAt(at + this.length));
      at += 1;
    }
    return `${shown}${text.slice(kept)}`;
  }

  private next(hash: number, leaving: number, entering: number): number {
    const without = (hash - (leaving * this.highest) % Resources.secretMaskModulus + Resources.secretMaskModulus) % Resources.secretMaskModulus;
    return (without * Resources.secretMaskBase + entering) % Resources.secretMaskModulus;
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
