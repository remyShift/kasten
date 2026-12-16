import type { AnchorHTMLAttributes, ComponentType } from 'react';

type AnchorProps = 'className' | 'style' | 'draggable' | 'children' | 'aria-label' | 'aria-current';

export interface LinkProps extends Pick<AnchorHTMLAttributes<HTMLAnchorElement>, AnchorProps> {
  href: string;
  /** False where the page stays as far down as it was: the link opens or closes something beside what is read. */
  scroll?: boolean;
}

/** A link as the caller of a shared component draws it: Next's on the site, a plain one in the Obsidian plugin (ADR 0041). */
export type LinkComponent = ComponentType<LinkProps>;
