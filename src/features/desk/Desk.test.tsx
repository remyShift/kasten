// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { en } from '@/shared/i18n/en';
import { fr } from '@/shared/i18n/fr';
import { indexVault } from '@/testing/temp-vault';
import type { DailyButtonProps } from './DailyCard';
import { Desk } from './Desk';
import { getDeskData } from './desk-data';

afterEach(cleanup);

const today = new Date(2026, 11, 11);

const FILES = {
  'Knowledge/CQRS.md': 'reads apart from writes',
  'Knowledge/Repository.md': 'see [[CQRS]]',
  'Writing/01-12-2026 - first event.md': 'planned',
  'Journal/11-06-2026.md': 'six months ago',
};
const CONFIG = {
  daily: { folder: 'Journal', pathFormat: 'DD-MM-YYYY' },
  shelves: [{ label: 'Scheduled', folder: 'Writing', dateFormat: 'DD-MM-YYYY' }],
};

function CallersButton({ className, first }: DailyButtonProps) {
  return <button className={className}>{first ? 'start my first daily' : "write today's daily"}</button>;
}

async function deskOf(files: Record<string, string>, config: Record<string, unknown> = CONFIG) {
  const { db, settings, drawers } = await indexVault(files, config);
  return {
    desk: getDeskData(db, settings, { today, creations: new Map(), drawers }),
    today,
    messages: fr,
    noteHref: (path: string) => `note:${path}`,
    obsidianHref: (path: string) => `obsidian:${path}`,
    DailyButton: CallersButton,
  };
}

const hrefsTo = (name: string) => screen.getAllByRole('link', { name }).map((link) => link.getAttribute('href'));

describe('Desk', () => {
  it('links its notes where the caller says', async () => {
    render(<Desk {...await deskOf(FILES)} />);
    expect(hrefsTo('CQRS')).toEqual(['note:Knowledge/CQRS.md']);
    expect(hrefsTo('01-12-2026 - first event')).toEqual(['note:Writing/01-12-2026 - first event.md']);
    expect(hrefsTo(fr.desk.open)).toEqual(['note:Journal/11-06-2026.md']);
  });

  it("opens today's daily in Obsidian, or the last one while today's is missing", async () => {
    render(<Desk {...await deskOf(FILES)} />);
    expect(hrefsTo(fr.desk.dailyOpen)).toEqual(['obsidian:Journal/11-06-2026.md']);
    cleanup();
    render(<Desk {...await deskOf({ ...FILES, 'Journal/11-12-2026.md': 'today' })} />);
    expect(hrefsTo(fr.desk.dailyOpen)).toEqual(['obsidian:Journal/11-12-2026.md']);
  });

  it("puts the caller's button on the daily card, told whether it starts the first daily", async () => {
    render(<Desk {...await deskOf(FILES)} />);
    expect(screen.getByRole('button', { name: "write today's daily" })).toBeTruthy();
    cleanup();
    render(<Desk {...await deskOf({ 'Knowledge/CQRS.md': 'no daily yet' })} />);
    expect(screen.getByRole('button', { name: 'start my first daily' })).toBeTruthy();
  });

  it("puts the caller's question card before the daily", async () => {
    render(<Desk {...await deskOf(FILES)} questionCard={<form aria-label="question" />} />);
    const question = screen.getByRole('form', { name: 'question' });
    const daily = screen.getByText(fr.desk.dailyMissing);
    expect(question.compareDocumentPosition(daily) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('leaves no empty cell where the question card would be when the caller has none', async () => {
    const { container } = render(<Desk {...await deskOf(FILES)} />);
    expect([...container.querySelectorAll('div')].filter((cell) => cell.childNodes.length === 0)).toEqual([]);
    expect(screen.getByText(fr.desk.dailyMissing)).toBeTruthy();
  });

  it('speaks the language of the messages it is given, on every card', async () => {
    const desk = await deskOf(FILES);
    render(<Desk {...desk} messages={en} />);
    for (const label of [
      'dailyMissing',
      'loanCard',
      'toFile',
      'pile',
      'mostCited',
      'overdueNote',
      'onThisDay',
    ] as const)
      expect(screen.getByText(en.desk[label])).toBeTruthy();
  });
});
