'use client';

import { useEffect, useEffectEvent, useLayoutEffect } from 'react';
import { useSharedMessages } from '@/shared/i18n/I18nProvider';
import { useProjectsHost, type ProjectView } from './projects-host';

/** The panel's place: the page it goes back to once closed. */
export interface PanelPlace {
  project: string;
  view: ProjectView;
}

interface OpenForm {
  panel: React.RefObject<HTMLElement | null>;
  place: PanelPlace;
  unsaved: boolean;
  save: () => Promise<void>;
}

/** Where Escape belongs to something else: a field it may clear, a dialog it closes, the body's editor. */
const KEEPS_ESCAPE = 'input, textarea, select, dialog, [contenteditable="true"]';

/**
 * The host listens to the keys (ADR 0041) and the panel decides by the focus, not by the event: seen
 * from the window, a key typed in a shadow root comes from its host element, and Obsidian sends the
 * keys of a detached window again without the path they took.
 */
export function usePanelKeys({ panel, place, unsaved, save }: OpenForm) {
  const question = useSharedMessages().projects.leaveUnsaved;
  const { followPanel, confirm, open, links } = useProjectsHost();
  const onSave = useEffectEvent(() => {
    const focused = focusedBeside(panel.current);
    if (!focused || !panel.current?.contains(focused)) return false;
    void save();
    return true;
  });
  const onClose = useEffectEvent(() => {
    if (innermost(focusedBeside(panel.current))?.closest(KEEPS_ESCAPE)) return false;
    if (!unsaved || confirm(question)) open(links.project(place.project, place.view), { scroll: false });
    return true;
  });
  // A layout effect: `useEffect` may run after the panel is painted, and a key pressed in between is lost.
  useLayoutEffect(() => followPanel({ save: () => onSave(), close: () => onClose(), unsaved }), [followPanel, unsaved]);
}

/** The document or the shadow root the panel is drawn in: what happens there is seen whole from it, and only from it. */
const rootOf = (element: Element | null) => element?.getRootNode() as Document | ShadowRoot | undefined;

const focusedBeside = (element: Element | null) => rootOf(element)?.activeElement ?? null;

/** A host can draw the editor in a shadow root of its own: seen from the panel, the focus is then on what holds it. */
function innermost(focused: Element | null): Element | null {
  const inside = focused?.shadowRoot?.activeElement;
  return inside ? innermost(inside) : focused;
}

/** A link that would leave changes not saved yet (another card, the close button, a tab) asks first. */
export function useLeaveGuard({ panel, unsaved }: Pick<OpenForm, 'panel' | 'unsaved'>) {
  const question = useSharedMessages().projects.leaveUnsaved;
  const { confirm } = useProjectsHost();
  useEffect(() => {
    const root = rootOf(panel.current);
    if (!unsaved || !root) return;
    function onClick(event: Event) {
      if (!leavesPage(event as MouseEvent) || confirm(question)) return;
      event.preventDefault();
      event.stopPropagation();
    }
    root.addEventListener('click', onClick, true);
    return () => root.removeEventListener('click', onClick, true);
  }, [panel, unsaved, question, confirm]);
}

function leavesPage(event: MouseEvent): boolean {
  // Not `instanceof Element`: a detached window of Obsidian has an `Element` of its own.
  const link = (event.target as Partial<Element> | null)?.closest?.('a[href]');
  if (!link || link.getAttribute('target') === '_blank') return false;
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}
