import type { VaultLinks } from '@/features/shell/link';
import type { SharedMessages } from '@/shared/i18n/shared-messages';
import { BAND } from './Card';
import { Dailies } from './Dailies';
import { DateStamp } from './DateStamp';
import { registerFormats } from './formats';
import { Inventory } from './Inventory';
import { KeyFigures } from './KeyFigures';
import { LinksState } from './LinksState';
import { MostCited } from './MostCited';
import { Orphans, Unreferenced, Unresolved } from './NoteLists';
import { Records } from './Records';
import type { RegistersData } from './registers-data';

export interface RegistersProps {
  registers: RegistersData;
  links: VaultLinks;
  messages: SharedMessages;
  /** What the days of `registers` count: the notes touched, or the notes created. The texts say which. */
  counted: 'activity' | 'creations';
  today: Date;
}

/** The statistics of the vault, drawn from what it is given: by the site and by the Obsidian plugin (ADR 0044). */
export function Registers({ registers, links, messages, counted, today }: RegistersProps) {
  const copy = messages.registers;
  const parts = { registers, links, copy, days: copy.days[counted], formats: registerFormats(messages, today) };
  return (
    <main className="mx-auto flex max-w-page flex-col gap-7 px-gutter pt-6 pb-16 max-md:px-4 max-md:pt-5 max-md:pb-12">
      <header className="flex flex-col gap-1.5">
        <h1 className="font-grotesk text-44 leading-none font-bold tracking-tighter">{copy.title}</h1>
        <p className="font-serif text-16 text-muted italic">{copy.subtitle}</p>
      </header>
      <KeyFigures {...parts} />
      <DateStamp {...parts} />
      <div className={BAND}>
        <Inventory {...parts} />
        <MostCited {...parts} />
      </div>
      <div className={BAND}>
        <LinksState {...parts} />
        <Records {...parts} />
        <Dailies {...parts} />
      </div>
      <div className={BAND}>
        <Orphans {...parts} />
        <Unreferenced {...parts} />
        <Unresolved {...parts} />
      </div>
    </main>
  );
}
