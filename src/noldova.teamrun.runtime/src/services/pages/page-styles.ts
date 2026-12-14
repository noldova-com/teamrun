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
  isTokenFunction,
  isTokenOpenCurly,
  isTokenSemicolon,
  isTokenString,
  isTokenURL,
  isTokenWhiteSpaceOrComment,
  tokenize
} from "@csstools/css-tokenizer";

import "@noldova/context.core";

import { PagesResources } from "./pages-resources.js";

export class PageStyles {
  private readonly dataOf: (source: string) => string | null;
  private readonly blocks: string[] = [];

  private rule: string = String.empty;
  private isInUrl: boolean = false;

  private constructor(dataOf: (source: string) => string | null) {
    this.dataOf = dataOf;
  }

  public static embed(css: string, dataOf: (source: string) => string | null): string {
    const styles = new PageStyles(dataOf);
    return tokenize({ css }).map(t => styles.read(t)).join(String.empty);
  }

  private read(token: CSSToken): string {
    const text = this.embedded(token);
    this.follow(token);
    return text;
  }

  private embedded(token: CSSToken): string {
    if (this.rule.length > 0 || this.blocks.at(-1) === PagesResources.fontRule)
      return token[1];
    if (isTokenURL(token)) {
      const data = this.dataOf(token[4].value);
      return Object.isNull(data) ? token[1] : PagesResources.formatCssUrl(data);
    }
    if (this.isInUrl && isTokenString(token)) {
      const data = this.dataOf(token[4].value);
      return Object.isNull(data) ? token[1] : PagesResources.formatCssString(data, token[1].charAt(0));
    }
    return token[1];
  }

  private follow(token: CSSToken): void {
    if (isTokenFunction(token))
      this.isInUrl = token[4].value.toLowerCase() === PagesResources.urlFunction;
    else if (!isTokenWhiteSpaceOrComment(token))
      this.isInUrl = false;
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
