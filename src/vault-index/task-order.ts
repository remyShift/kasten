/**
 * The order of a project's tasks, shared by the board the server sends and the one a move redraws
 * before the server answers, so a moved card does not jump once it does. Strings are compared by code
 * unit rather than with `localeCompare`, whose order hangs on the locale of the side that runs it.
 */
export function byTitle(left: Ordered, right: Ordered): number {
  return byCodeUnit(left.title.toLowerCase(), right.title.toLowerCase()) || byCodeUnit(left.path, right.path);
}

interface Ordered {
  title: string;
  path: string;
}

function byCodeUnit(left: string, right: string): number {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}
