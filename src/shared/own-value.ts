/** A record read by a key from the outside, such as a status name: an inherited `constructor` is not a value. */
export function ownValue<V>(record: Record<string, V>, key: string): V | undefined {
  return Object.hasOwn(record, key) ? record[key] : undefined;
}
