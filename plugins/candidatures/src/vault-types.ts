/** What Kasten's API v1 gives for a note (ADR 0031), as Obsidian's properties read. */
export type PropertyValue = string | number | boolean | PropertyValue[];
export type Properties = Record<string, PropertyValue>;

/** A note of the folder with a `status`. */
export interface Task {
  path: string;
  title: string;
  status: string;
  /** As the note writes it (a number stays one): a change must expect it. */
  rawStatus: PropertyValue;
  properties: Properties;
}
