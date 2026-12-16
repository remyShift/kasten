import { DEFAULT_SCHEMA, load, Type } from 'js-yaml';

/**
 * Numbers as YAML 1.1 writes them, where js-yaml 4 follows YAML 1.2: `12:30` is in base 60, `017` in octal, `1_000`
 * is a thousand. Notes have always been read this way, and the writer quotes a text that would be taken for one
 * (ADR 0039).
 */
const INTEGER =
  /^[-+]?(?:0|0b[01_]*[01]|0x[\da-fA-F_]*[\da-fA-F]|0[0-7_]*[0-7]|[1-9]|[1-9][\d_]*\d|[1-9][\d_]*(?::[0-5]?\d)+)$/;
const FLOAT =
  /^(?!.*_$)(?:[-+]?(?:0|[1-9][\d_]*)(?:\.[\d_]*)?(?:[eE][-+]?\d+)?|\.[\d_]+(?:[eE][-+]?\d+)?|[-+]?\d[\d_]*(?::[0-5]?\d)+\.[\d_]*|[-+]?\.(?:inf|Inf|INF)|\.(?:nan|NaN|NAN))$/;
const OCTAL = /^0[0-7]+$/;
const SEXAGESIMAL_BASE = 60;

const NUMBERS_OF_YAML_1_1 = DEFAULT_SCHEMA.extend({
  implicit: [numberType('int', INTEGER), numberType('float', FLOAT)],
});

/** Throws when the text is not valid YAML. Runs no code, whatever the text holds. */
export function readYaml(text: string): unknown {
  return load(text, { schema: NUMBERS_OF_YAML_1_1 });
}

function numberType(tag: 'int' | 'float', pattern: RegExp): Type {
  return new Type(`tag:yaml.org,2002:${tag}`, {
    kind: 'scalar',
    resolve: (text: string | null) => text !== null && pattern.test(text),
    construct: signedNumber,
  });
}

function signedNumber(text: string): number {
  const digits = text.replaceAll('_', '').replace(/^[-+]/, '').toLowerCase();
  return text.startsWith('-') ? -unsignedNumber(digits) : unsignedNumber(digits);
}

function unsignedNumber(digits: string): number {
  if (digits === '.inf') return Infinity;
  if (digits === '.nan') return NaN;
  if (OCTAL.test(digits)) return Number(`0o${digits}`);
  return digits.split(':').reduce((total, part) => total * SEXAGESIMAL_BASE + Number(part), 0);
}
