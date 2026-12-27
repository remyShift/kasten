import type { AnchorHTMLAttributes, ComponentType, MouseEventHandler } from 'react';

export interface LinkProps extends Pick<
  AnchorHTMLAttributes<HTMLAnchorElement>,
  'className' | 'style' | 'children' | 'aria-current'
> {
  href: string;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
}

export type LinkComponent = ComponentType<LinkProps>;

export interface VaultLinks {
  Link: LinkComponent;
  noteHref: (path: string) => string;
  folderHref: (folder: string) => string;
}
