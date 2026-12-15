/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type DefaultTreeAdapterTypes, html as names, parse } from "parse5";

import "@noldova/context.core";

import { MarkupEdit } from "../../models/pages/markup-edit.js";
import { PageStyles } from "./page-styles.js";
import { PagesResources } from "./pages-resources.js";

export class PageMarkup {
  private readonly html: string;
  private readonly dataOf: (source: string) => string | null;
  private readonly refuseMerged: (source: string) => null;
  private readonly checkAddress: (source: string) => void;
  private readonly edits: Map<number, MarkupEdit> = new Map();

  private constructor(html: string, dataOf: (source: string) => string | null, refuseMerged: (source: string) => null, checkAddress: (source: string) => void) {
    this.html = html;
    this.dataOf = dataOf;
    this.refuseMerged = refuseMerged;
    this.checkAddress = checkAddress;
  }

  public static embed(page: string, dataOf: (source: string) => string | null, refuseMerged: (source: string) => null): string {
    const html = page.replace(PagesResources.byteOrderMark, String.empty);
    return `${page.slice(0, page.length - html.length)}${new PageMarkup(html, dataOf, refuseMerged, () => undefined).readAll()}`;
  }

  public static checkAddresses(html: string, check: (source: string) => null): void {
    new PageMarkup(html, check, check, check).readAll();
  }

  private readAll(): string {
    const waiting: DefaultTreeAdapterTypes.Node[] = [parse(this.html, { sourceCodeLocationInfo: true })];
    for (let node = waiting.pop(); !Object.isUndefined(node); node = waiting.pop()) {
      if ("tagName" in node)
        this.read(node);
      if ("childNodes" in node)
        for (const child of node.childNodes.toReversed())
          waiting.push(child);
      if ("content" in node)
        waiting.push(node.content);
    }
    return this.text;
  }

  private get text(): string {
    const parts: string[] = [];
    let end = 0;
    for (const edit of [...this.edits.values()].sort((t, u) => t.start - u.start)) {
      parts.push(this.html.slice(end, edit.start), edit.text);
      end = edit.end;
    }
    return [...parts, this.html.slice(end)].join(String.empty);
  }

  private read(element: DefaultTreeAdapterTypes.Element): void {
    for (const attribute of element.attrs.filter(t => PagesResources.addressAttributes.has(t.name)))
      this.checkAddress(attribute.value);
    for (const attribute of element.attrs.filter(t => PagesResources.addressListAttributes.has(t.name)))
      for (const listed of attribute.value.matchAll(PagesResources.listedAddress))
        this.checkAddress(String(listed[1]));
    if (element.tagName === PagesResources.imageElement)
      this.readAttribute(element, PagesResources.sourceAttribute, this.dataOf);
    this.readAttribute(element, PagesResources.styleName, t => PageStyles.embed(t, this.dataOf));
    if (PagesResources.mergedElements.has(element.tagName))
      this.readMerged(element);
    if (element.tagName === PagesResources.styleName)
      for (const child of element.childNodes)
        this.readStyles(child, element.namespaceURI === names.NS.HTML);
  }

  private readAttribute(element: DefaultTreeAdapterTypes.Element, name: string, change: (value: string) => string | null): void {
    const value = element.attrs.find(t => t.name === name)?.value;
    const place = element.sourceCodeLocation?.attrs?.[name];
    if (Object.isUndefined(value) || Object.isUndefined(place) || this.edits.has(place.startOffset))
      return;
    const changed = change(value);
    if (!Object.isNull(changed) && changed !== value)
      this.edits.set(place.startOffset, new MarkupEdit(place.startOffset, place.endOffset, PagesResources.formatAttribute(name, changed)));
  }

  private readMerged(element: DefaultTreeAdapterTypes.Element): void {
    const style = element.attrs.find(t => t.name === PagesResources.styleName);
    if (!Object.isUndefined(style) && Object.isUndefined(element.sourceCodeLocation?.attrs?.[PagesResources.styleName]))
      PageStyles.embed(style.value, this.refuseMerged);
  }

  private readStyles(child: DefaultTreeAdapterTypes.ChildNode, isRaw: boolean): void {
    const place = child.sourceCodeLocation;
    if (!("value" in child) || Object.isNullOrUndefined(place))
      return;
    const css = isRaw ? this.html.slice(place.startOffset, place.endOffset) : child.value;
    const changed = PageStyles.embed(css, this.dataOf);
    if (changed !== css)
      this.edits.set(place.startOffset, new MarkupEdit(place.startOffset, place.endOffset, isRaw ? changed : PagesResources.formatText(changed)));
  }
}
