import { delimiter, dirname, isAbsolute } from 'node:path';

/**
 * The environment of a program, which finds what is installed beside it: an app opened from the Dock has a short
 * PATH, without Node for a script that asks for it.
 */
export function programEnvironment(command: string, env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  if (!isAbsolute(command)) return env;
  return { ...env, PATH: [dirname(command), env.PATH].filter(Boolean).join(delimiter) };
}
