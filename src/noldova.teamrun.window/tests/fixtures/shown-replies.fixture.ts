/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ShownReplies {
  private readonly added: Element[] = [];

  public show(html: string): HTMLElement {
    const reply = document.createElement("div");
    reply.innerHTML = html;
    document.body.append(reply);
    this.added.push(reply);
    return reply;
  }

  public removeAll(): void {
    for (const reply of this.added.splice(0))
      reply.remove();
  }
}
