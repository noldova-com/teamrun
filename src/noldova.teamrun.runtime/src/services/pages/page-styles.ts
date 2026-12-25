/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  type CSSToken,
  isTokenAtKeyword,
  isTokenCloseCurly,
  isTokenCloseParen,
  isTokenFunction,
  isTokenOpenCurly,
  isTokenOpenParen,
  isTokenSemicolon,
  isTokenString,
  isTokenURL,
  tokenize
} from "@csstools/css-tokenizer";

import "@noldova/context.core";

import { PagesResources } from "./pages-resources.js";

export class PageStyles {
  private readonly dataOf: (source: string) => string | null;
  private readonly refuseFile: (source: string) => null;
  private readonly blocks: string[] = [];
  private readonly functions: string[] = [];

  private rule: string = String.empty;

  private constructor(dataOf: (source: string) => string | null, refuseFile: (source: string) => null) {
    this.dataOf = dataOf;
    this.refuseFile = refuseFile;
  }

  public static embed(css: string, dataOf: (source: string) => string | null, refuseFile: (source: string) => null): string {
    const styles = new PageStyles(dataOf, refuseFile);
    return tokenize({ css }).map(t => styles.read(t)).join(String.empty);
  }

  private read(token: CSSToken): string {
    const text = this.embedded(token);
    this.follow(token);
    return text;
  }

  private embedded(token: CSSToken): string {
    const source = this.sourceOf(token);
    const isInRule = this.rule.length > 0;
    if (Object.isNull(source) || isInRule && this.rule !== PagesResources.importRule)
      return token[1];
    const data = isInRule || this.blocks.at(-1) === PagesResources.fontRule ? this.refuseFile(source) : this.dataOf(source);
    if (Object.isNull(data))
      return token[1];
    return isTokenURL(token) ? PagesResources.formatCssUrl(data) : PagesResources.formatCssString(data, token[1].charAt(0));
  }

  private sourceOf(token: CSSToken): string | null {
    if (isTokenURL(token))
      return token[4].value;
    if (!isTokenString(token))
      return null;
    const around = this.functions.at(-1);
    const isAddress = Object.isUndefined(around) ? this.rule === PagesResources.importRule : PagesResources.addressFunctions.has(around);
    return isAddress ? token[4].value : null;
  }

  private follow(token: CSSToken): void {
    if (isTokenFunction(token))
      this.functions.push(token[4].value.toLowerCase());
    else if (isTokenOpenParen(token))
      this.functions.push(token[1]);
    else if (isTokenCloseParen(token))
      this.functions.pop();
    else if (isTokenOpenCurly(token) || isTokenCloseCurly(token) || isTokenSemicolon(token))
      this.functions.length = 0;
    if (isTokenAtKeyword(token))
      this.rule = token[4].value.toLowerCase();
    else if (isTokenOpenCurly(token)) {
      this.blocks.push(this.rule);
      this.rule = String.empty;
    }
    else if (isTokenCloseCurly(token)) {
      this.blocks.pop();
      this.rule = String.empty;
    }
    else if (isTokenSemicolon(token))
      this.rule = String.empty;
  }
}
