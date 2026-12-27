export const number = (value: number, options?: Intl.NumberFormatOptions) => value.toLocaleString('en-US', options);
export const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);
