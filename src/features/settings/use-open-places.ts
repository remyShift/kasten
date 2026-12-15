import { useState } from 'react';
import type { Place, Section, SettingsTab } from './settings-places';

/** The tab shown, kept in the address so a reload comes back to it, and General's unfolded sections. */
export function useOpenPlaces(initialTab: SettingsTab) {
  const [tab, setTab] = useState(initialTab);
  const [unfolded, setUnfolded] = useState<Section[]>(['projects']);

  function select(next: SettingsTab) {
    setTab(next);
    const { pathname } = window.location;
    window.history.replaceState(null, '', next === 'general' ? pathname : `${pathname}?tab=${next}`);
  }

  const fold = (section: Section) => setUnfolded((current) => current.filter((other) => other !== section));
  const unfold = (sections: Section[]) => setUnfolded((current) => [...new Set([...current, ...sections])]);

  /** Unfolds every section among the places, and goes to the first one unless the tab shown holds one. */
  function reveal(places: Place[]) {
    unfold(places.flatMap(({ section }) => section ?? []));
    const [first] = places;
    if (first && !places.some((place) => place.tab === tab)) select(first.tab);
  }

  return { tab, select, unfolded, fold, unfold, reveal };
}
