/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class TypedDispatcher {
  public readonly tool: string;
  public readonly server: string | null;
  public readonly name: string;
  public readonly input: string;

  public constructor(tool: string, server: string | null, name: string, input: string) {
    this.tool = tool;
    this.server = server;
    this.name = name;
    this.input = input;
  }
}
