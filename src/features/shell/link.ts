import type { AnchorHTMLAttributes, ComponentType, MouseEventHandler } from 'react';

export interface LinkProps extends Pick<
  AnchorHTMLAttributes<HTMLAnchorElement>,
  'className' | 'style' | 'children' | 'aria-current'
> {
  href: string;
  /** Called as the link is followed: what holds it may have to close. */
  onClick?: MouseEventHandler<HTMLAnchorElement>;
}

/** A link as the caller of the header's parts draws it: Next's on the site, a plain one in the Obsidian plugin (ADR 0041). */
export type LinkComponent = ComponentType<LinkProps>;

/** Where a page that lists notes and folders leads, which its caller alone knows (ADR 0044). */
export interface VaultLinks {
  Link: LinkComponent;
  noteHref: (path: string) => string;
  folderHref: (folder: string) => string;
}
