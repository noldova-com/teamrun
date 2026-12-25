/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { randomBytes } from "node:crypto";
import { type DefaultTreeAdapterTypes, html as names, parse, type Token } from "parse5";

import "@noldova/context.core";

import { MarkupEdit } from "../../models/pages/markup-edit.js";
import { PageStyles } from "./page-styles.js";
import { PagesResources } from "./pages-resources.js";

export class PageMarkup {
  private readonly html: string;
  private readonly dataOf: (source: string) => string | null;
  private readonly refuseMerged: (source: string) => null;
  private readonly refuseFile: (source: string) => null;
  private readonly checkAddress: (source: string) => void;
  private readonly edits: Map<number, MarkupEdit> = new Map();

  private constructor(html: string, dataOf: (source: string) => string | null, refuseMerged: (source: string) => null, refuseFile: (source: string) => null,
    checkAddress: (source: string) => void) {
    this.html = html;
    this.dataOf = dataOf;
    this.refuseMerged = refuseMerged;
    this.refuseFile = refuseFile;
    this.checkAddress = checkAddress;
  }

  public static embed(page: string, check: (source: string) => null, dataOf: (source: string) => string | null, refuseMerged: (source: string) => null,
    refuseFile: (source: string) => null): string {
    if (!page.includes(PagesResources.elementStart))
      return page;
    const html = page.replace(PagesResources.byteOrderMark, String.empty);
    const originals = new Map<string, string>();
    const masked = html.replace(PagesResources.pictureMark, mark => {
      const address = PagesResources.keptAddress + randomBytes(16).toString("base64url");
      originals.set(address, mark.slice(0, address.length));
      return address + mark.slice(address.length);
    });
    const document = parse(masked, { sourceCodeLocationInfo: true });
    new PageMarkup(masked, check, check, check, check).readAll(document);
    const images = new PageMarkup(html, dataOf, refuseMerged, refuseFile, () => undefined);
    images.readAll(document, originals);
    return page.slice(0, page.length - html.length) + images.text;
  }

  public static checkAddresses(html: string, check: (source: string) => null): void {
    if (html.includes(PagesResources.elementStart))
      new PageMarkup(html, check, check, check, check).readAll(parse(html, { sourceCodeLocationInfo: true }));
  }

  private readAll(document: DefaultTreeAdapterTypes.Document, originals: ReadonlyMap<string, string> = new Map()): void {
    const waiting: DefaultTreeAdapterTypes.Node[] = [document];
    for (let node = waiting.pop(); !Object.isUndefined(node); node = waiting.pop()) {
      if ("tagName" in node) {
        if (originals.size > 0)
          PageMarkup.restoreAddresses(node, originals);
        this.read(node);
      }
      if ("childNodes" in node)
        for (const child of node.childNodes.toReversed())
          waiting.push(child);
      if ("content" in node)
        waiting.push(node.content);
    }
  }

  private static restoreAddresses(element: DefaultTreeAdapterTypes.Element, originals: ReadonlyMap<string, string>): void {
    const restore = (address: string): string => originals.get(address) ?? address;
    for (const attribute of element.attrs)
      attribute.value = attribute.value.replace(PagesResources.maskedAddress, restore);
    if (element.tagName === PagesResources.styleName && element.namespaceURI !== names.NS.HTML)
      for (const child of element.childNodes)
        if ("value" in child)
          child.value = child.value.replace(PagesResources.maskedAddress, restore);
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
    for (const attribute of element.attrs)
      this.readAttribute(element, attribute);
    if (element.tagName === PagesResources.styleName)
      for (const child of element.childNodes)
        this.readStyles(child, element.namespaceURI === names.NS.HTML);
  }

  private readAttribute(element: DefaultTreeAdapterTypes.Element, attribute: Token.Attribute): void {
    const name = Object.isUndefined(attribute.prefix) ? attribute.name : `${attribute.prefix}:${attribute.name}`;
    const place = element.sourceCodeLocation?.attrs?.[name];
    if (Object.isUndefined(place)) {
      if (PagesResources.mergedElements.has(element.tagName))
        this.changedOf(element, attribute, this.refuseMerged);
      return;
    }
    if (this.edits.has(place.startOffset))
      return;
    const changed = this.changedOf(element, attribute, this.dataOf);
    if (!Object.isNull(changed) && changed !== attribute.value)
      this.edits.set(place.startOffset, new MarkupEdit(place.startOffset, place.endOffset, PagesResources.formatAttribute(name, changed)));
  }

  private changedOf(element: DefaultTreeAdapterTypes.Element, { name, value }: Token.Attribute, dataOf: (source: string) => string | null): string | null {
    const isDrawing = element.namespaceURI === names.NS.SVG;
    if (name === PagesResources.styleName || isDrawing && PagesResources.drawingStyles.has(name))
      return PageStyles.embed(value, dataOf, this.refuseFile);
    if (PagesResources.pictureLists.get(element.tagName) === name)
      return value.replace(PagesResources.listedAddress, (listed: string, source: string) => (dataOf(source) ?? source) + listed.slice(source.length));
    if (PagesResources.pictureAttributes.get(element.tagName) === name)
      return dataOf(value);
    if (PagesResources.fileAttributes.get(element.tagName) === name)
      return this.refuseFile(value);
    if (name === PagesResources.framedPageAttribute)
      return this.framedPageOf(value);
    if (name !== PagesResources.linkAttribute)
      return null;
    if (isDrawing)
      return element.tagName === PagesResources.anchorElement ? null : this.refuseFile(value);
    return element.tagName === PagesResources.linkElement ? this.linkedOf(element, value) : null;
  }

  private framedPageOf(html: string): string {
    const page = new PageMarkup(html, this.dataOf, this.refuseMerged, this.refuseFile, this.checkAddress);
    page.readAll(parse(html, { sourceCodeLocationInfo: true }));
    return page.text;
  }

  private linkedOf(element: DefaultTreeAdapterTypes.Element, source: string): string | null {
    const words = element.attrs.filter(t => PagesResources.linkKindAttributes.has(t.name)).flatMap(t => t.value.toLowerCase().split(PagesResources.wordBreaks));
    if (words.some(t => PagesResources.pictureLinks.has(t)))
      return this.dataOf(source);
    return words.some(t => PagesResources.fileLinks.has(t)) ? this.refuseFile(source) : null;
  }

  private readStyles(child: DefaultTreeAdapterTypes.ChildNode, isRaw: boolean): void {
    const place = child.sourceCodeLocation;
    if (!("value" in child) || Object.isNullOrUndefined(place))
      return;
    const css = isRaw ? this.html.slice(place.startOffset, place.endOffset) : child.value;
    const changed = PageStyles.embed(css, this.dataOf, this.refuseFile);
    if (changed !== css)
      this.edits.set(place.startOffset, new MarkupEdit(place.startOffset, place.endOffset, isRaw ? changed : PagesResources.formatText(changed)));
  }
}
