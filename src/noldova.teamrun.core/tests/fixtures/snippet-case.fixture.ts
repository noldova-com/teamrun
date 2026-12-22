/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class SnippetCase {
  public readonly query: string;
  public readonly text: string;
  public readonly snippet: string;

  public constructor(query: string, text: string, snippet: string) {
    this.query = query;
    this.text = text;
    this.snippet = snippet;
  }
}
