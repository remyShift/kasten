import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { settingsTabOf, type Place, type Section, type SettingsTab } from './settings-places';

/** The tab shown, which the address alone holds, so a reload or a link leads to it, and General's unfolded sections. */
export function useOpenPlaces() {
  const tab = settingsTabOf(useSearchParams().get('tab'));
  const [unfolded, setUnfolded] = useState<Section[]>(['projects']);

  function select(next: SettingsTab) {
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

  const shows = (place: Place) => place.tab === tab && (place.section === null || unfolded.includes(place.section));

  return { tab, select, unfolded, fold, unfold, reveal, shows };
}
