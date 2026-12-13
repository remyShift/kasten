import { isCheckbox, isElement, NESTED_LIST, visitElements, type Content, type Element } from './checkbox-lines';

/**
 * A rehype plugin wrapping each task's own text, after its box and before its nested items, in a
 * `span.task-text`: a ticked task is struck through without striking the tasks nested under it.
 */
export function taskText() {
  return (tree: { children: Content[] }) => visitElements(tree.children, wrapOwnText);
}

function wrapOwnText(item: Element): void {
  if (item.tagName !== 'li') return;
  const holder = textHolder(item);
  if (!holder) return;
  const box = holder.children.findIndex((node) => isElement(node) && isCheckbox(node));
  const rest = holder.children.slice(box + 1);
  const nested = rest.findIndex((node) => isElement(node) && NESTED_LIST.has(node.tagName));
  const own = nested === -1 ? rest : rest.slice(0, nested);
  if (own.length === 0) return;
  const wrapper: Element = {
    type: 'element',
    tagName: 'span',
    properties: { className: ['task-text'] },
    children: own,
  };
  holder.children = [...holder.children.slice(0, box + 1), wrapper, ...rest.slice(own.length)];
}

/** Where the box and the task's text sit: the item in a tight list, its paragraph in a loose one. */
function textHolder(item: Element): Element | undefined {
  const first = item.children.find((node) => isElement(node) || node.value.trim() !== '');
  if (!first || !isElement(first)) return undefined;
  if (isCheckbox(first)) return item;
  if (first.tagName !== 'p') return undefined;
  return first.children.some((node) => isElement(node) && isCheckbox(node)) ? first : undefined;
}
