/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class StyleSelectors {
  public static naming(name: string): readonly string[] {
    return [...document.styleSheets].flatMap(t => StyleSelectors.of(t.cssRules)).filter(t => t.includes(name));
  }

  private static of(rules: CSSRuleList): readonly string[] {
    return [...rules].flatMap(t => t instanceof CSSStyleRule ? [t.selectorText] : t instanceof CSSGroupingRule ? StyleSelectors.of(t.cssRules) : []);
  }
}
