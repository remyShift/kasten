import { describe, expect, it } from 'vitest';
import { readManifest } from './manifest';

const valid = {
  id: 'job-search',
  name: 'Job search',
  version: '1.0.0',
  apiVersion: 1,
  settings: [{ key: 'greeting', label: { en: 'Greeting', fr: 'Salutation' } }],
  contributions: [{ type: 'tab', entry: 'index.html' }],
};

describe('readManifest', () => {
  it('reads a manifest that speaks a version Kasten knows', () => {
    const read = readManifest(JSON.stringify(valid), 'job-search');
    expect(read).toEqual({ ok: true, manifest: { ...valid } });
  });

  it('gives a declared setting without a label its key as label', () => {
    const read = readManifest(JSON.stringify({ ...valid, settings: [{ key: 'greeting' }] }), 'job-search');
    expect(read.ok && read.manifest.settings).toEqual([{ key: 'greeting', label: { en: 'greeting' } }]);
  });

  it('refuses text that is not JSON', () => {
    expect(readManifest('{', 'job-search')).toEqual({ ok: false, reason: 'invalid-manifest' });
  });

  it('refuses a manifest without a tab', () => {
    const read = readManifest(JSON.stringify({ ...valid, contributions: [] }), 'job-search');
    expect(read).toEqual({ ok: false, reason: 'invalid-manifest' });
  });

  it('refuses an entry outside the plugin folder', () => {
    for (const entry of ['../index.html', '/etc/passwd', 'a/../../b.html', '.hidden/index.html']) {
      const read = readManifest(JSON.stringify({ ...valid, contributions: [{ type: 'tab', entry }] }), 'job-search');
      expect(read, entry).toEqual({ ok: false, reason: 'invalid-manifest' });
    }
  });

  it('refuses a manifest whose id is not its folder name', () => {
    expect(readManifest(JSON.stringify(valid), 'other')).toEqual({ ok: false, reason: 'id-mismatch' });
  });

  it('reads a manifest that speaks API v2 (ADR 0035)', () => {
    const read = readManifest(JSON.stringify({ ...valid, apiVersion: 2 }), 'job-search');
    expect(read.ok && read.manifest.apiVersion).toBe(2);
  });

  it('refuses an api version Kasten does not speak', () => {
    const read = readManifest(JSON.stringify({ ...valid, apiVersion: 99 }), 'job-search');
    expect(read).toEqual({ ok: false, reason: 'unknown-api-version' });
  });

  it("refuses a setting named like the tab's own label or folder, which init gives under those names", () => {
    for (const key of ['tabLabel', 'folder']) {
      const read = readManifest(JSON.stringify({ ...valid, settings: [{ key }] }), 'job-search');
      expect(read, key).toEqual({ ok: false, reason: 'invalid-manifest' });
    }
  });

  it('refuses a setting key that is not a plain name, as the config keeps it under that key', () => {
    for (const key of ['', 'a.b', 'with space']) {
      const read = readManifest(JSON.stringify({ ...valid, settings: [{ key }] }), 'job-search');
      expect(read, key).toEqual({ ok: false, reason: 'invalid-manifest' });
    }
  });
});
