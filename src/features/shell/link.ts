import type { AnchorHTMLAttributes, ComponentType } from 'react';

export interface LinkProps extends Pick<
  AnchorHTMLAttributes<HTMLAnchorElement>,
  'className' | 'children' | 'aria-current'
> {
  href: string;
}

/** A link as the caller of the header's parts draws it: Next's on the site, a plain one in the Obsidian plugin (ADR 0041). */
export type LinkComponent = ComponentType<LinkProps>;
