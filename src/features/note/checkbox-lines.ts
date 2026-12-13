import type { ExtraProps } from 'react-markdown';

export type Element = NonNullable<ExtraProps['node']>;
export type Content = Element['children'][number];

export const isElement = (node: Content): node is Element => node.type === 'element';
export const isCheckbox = (element: Element) => element.tagName === 'input' && element.properties.type === 'checkbox';
export const NESTED_LIST = new Set(['ul', 'ol']);

/**
 * A rehype plugin giving each checkbox of a rendered note the body line of its list item and the
 * item's own text: a tick names its line (ADR 0024), and the box has a name for screen readers.
 */
export function checkboxLines() {
  return (tree: { children: Content[] }) => visitElements(tree.children, stampCheckbox);
}

/** The line and label the plugin gave a checkbox, as props for `Checkbox`. */
export function checkboxPlace(node: Element | undefined): { line?: number; label?: string } {
  const { dataLine, ariaLabel } = node?.properties ?? {};
  return {
    line: typeof dataLine === 'number' ? dataLine : undefined,
    label: typeof ariaLabel === 'string' ? ariaLabel : undefined,
  };
}

export function visitElements(nodes: Content[], visit: (element: Element) => void): void {
  for (const node of nodes) {
    if (!isElement(node)) continue;
    visit(node);
    visitElements(node.children, visit);
  }
}

function stampCheckbox(item: Element): void {
  if (item.tagName !== 'li' || !item.position) return;
  const box = boxOf(item);
  if (!box) return;
  box.properties.dataLine = item.position.start.line;
  box.properties.ariaLabel = ownText(item.children).replace(/\s+/g, ' ').trim();
}

/** The item's box: its first child in a tight list, the first child of its paragraph in a loose one. */
function boxOf(item: Element): Element | undefined {
  const first = item.children.find((node) => isElement(node) || node.value.trim() !== '');
  if (!first || !isElement(first)) return undefined;
  if (isCheckbox(first)) return first;
  if (first.tagName !== 'p') return undefined;
  return first.children.find((node): node is Element => isElement(node) && isCheckbox(node));
}

/** The text of an item without the items nested in it. */
function ownText(nodes: Content[]): string {
  return nodes
    .map((node) => {
      if (node.type === 'text') return node.value;
      if (isElement(node) && !NESTED_LIST.has(node.tagName)) return ` ${ownText(node.children)} `;
      return ' ';
    })
    .join('');
}
