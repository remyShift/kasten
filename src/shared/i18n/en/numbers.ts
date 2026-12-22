export const number = (value: number, options?: Intl.NumberFormatOptions) => value.toLocaleString('en-US', options);
/** English counts zero as plural ("0 cards"), where French keeps it singular. */
export const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);
