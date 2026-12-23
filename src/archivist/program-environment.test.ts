import { describe, expect, it } from 'vitest';
import { programEnvironment } from './program-environment';

describe('programEnvironment', () => {
  it('lets a program named by its path find what is installed beside it, first', () => {
    const env = programEnvironment('/opt/node/bin/npx', { NODE_ENV: 'test', PATH: '/usr/bin:/bin' });
    expect(env).toEqual({ NODE_ENV: 'test', PATH: '/opt/node/bin:/usr/bin:/bin' });
  });

  it('gives a path to a program that had none', () => {
    expect(programEnvironment('/opt/node/bin/npx', { NODE_ENV: 'test' }).PATH).toBe('/opt/node/bin');
  });

  it('changes nothing for a command looked for in the PATH', () => {
    const env = { NODE_ENV: 'test', PATH: '/usr/bin' } as const;
    expect(programEnvironment('claude', env)).toEqual(env);
  });
});
