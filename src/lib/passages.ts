import { createHash } from "node:crypto";
import { unified } from "unified";
import parse from "rehype-parse";
import stringify from "rehype-stringify";
import type { Element, RootContent } from "hast";

const processor = unified().use(parse, { fragment: true }).use(stringify);
const blocks = new Set(["p", "h1", "h2", "h3", "h4", "h5", "h6", "li", "pre", "blockquote", "td", "div"]);

function text(node: RootContent): string {
  if (node.type === "text") return node.value;
  if (node.type !== "element") return "";
  return node.tagName === "br" ? " " : node.children.map(text).join("");
}

// Attach references to the actual rendered blocks, independent of wrapping or screen size.
export function passages(html: string) {
  const tree = processor.parse(html);
  const elements: Element[] = [];
  function visit(node: RootContent) {
    if (node.type !== "element") return;
    delete node.properties.dataPassage;
    const start = elements.length;
    node.children.forEach(visit);
    if (start === elements.length && blocks.has(node.tagName) && text(node).trim()) elements.push(node);
  }
  tree.children.forEach(visit);
  if (!elements.length) {
    const wrapper: Element = { type: "element", tagName: "div", properties: {}, children: tree.children.filter(node => node.type !== "doctype") };
    tree.children = [wrapper];
    elements.push(wrapper);
  }
  const counts = new Map<string, number>();
  const hashes = elements.map(element => {
    const value = text(element).normalize("NFC").trim().replace(/\s+/g, " ");
    const hash = createHash("sha256").update(value).digest("hex").slice(0, 32);
    counts.set(hash, (counts.get(hash) ?? 0) + 1);
    return hash;
  });
  const anchors = hashes.map((hash, i) => {
    const anchor = counts.get(hash) === 1 ? hash : hash + "-repeat";
    elements[i].properties.dataPassage = anchor;
    return anchor;
  });
  return { anchors, html: () => processor.stringify(tree) };
}
