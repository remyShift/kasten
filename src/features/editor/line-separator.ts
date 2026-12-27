/** CodeMirror joins lines with `\n` by default. */
export function lineSeparatorOf(body: string): '\r\n' | '\n' {
  const first = body.indexOf('\n');
  return first > 0 && body[first - 1] === '\r' ? '\r\n' : '\n';
}
