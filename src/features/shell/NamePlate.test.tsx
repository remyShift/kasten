// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { fr } from '@/shared/i18n/fr';
import type { LinkProps } from '@/shared/ui/link';
import { NamePlate } from './NamePlate';

afterEach(cleanup);

const Link = ({ href, children }: LinkProps) => <a href={href}>{children}</a>;

describe('NamePlate', () => {
  it('names the cabinet and counts its notes, a link to where its caller says', () => {
    render(<NamePlate owner="Ada" noteCount={15} href="#desk" messages={fr} Link={Link} />);
    const plate = screen.getByRole('link');
    expect(plate.getAttribute('href')).toBe('#desk');
    expect(plate.textContent).toContain(fr.header.plate('Ada'));
    expect(plate.textContent).toContain(fr.header.noteCount(15));
  });

  it('counts nothing while no vault is open', () => {
    render(<NamePlate owner="" noteCount={null} href="/" messages={fr} Link={Link} />);
    expect(screen.getByRole('link').textContent).toBe(fr.header.plate(''));
  });
});
