import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { embeddedPackageOf, formatNotices, packageDirOf, readNotice } from './thirdPartyNotices';

describe('open-source notices of the bundle', () => {
  it('finds the package a bundled module belongs to', () => {
    expect(packageDirOf('D:\\app\\node_modules\\three\\build\\three.module.js')).toBe(
      'D:/app/node_modules/three',
    );
    expect(packageDirOf('/app/node_modules/@radix-ui/react-tabs/dist/index.mjs?v=1')).toBe(
      '/app/node_modules/@radix-ui/react-tabs',
    );
    expect(packageDirOf('/app/src/app/App.tsx')).toBeUndefined();
  });

  it('knows the library that three.js carries a copy of', () => {
    expect(
      embeddedPackageOf(
        'D:\\app\\node_modules\\three\\examples\\jsm\\libs\\meshopt_decoder.module.js',
      ),
    ).toBe('meshoptimizer');
    expect(embeddedPackageOf('/app/node_modules/three/build/three.module.js')).toBeUndefined();
  });

  it('can read the notice of that library from this project', () => {
    const notice = readNotice(path.resolve('node_modules/meshoptimizer'));

    expect(notice?.name).toBe('meshoptimizer');
    expect(notice?.licence).toBe('MIT');
    expect(notice?.text).toMatch(/Permission is hereby granted, free of charge/);
  });

  it('lists every package by name, with its licence text', () => {
    const text = formatNotices('App', [
      { name: 'zeta', version: '2.0.0', licence: 'MIT', text: 'Zeta licence text' },
      { name: 'alpha', version: '1.0.0', licence: 'ISC', text: undefined },
    ]);

    expect(text.indexOf('alpha 1.0.0 - ISC')).toBeLessThan(text.indexOf('zeta 2.0.0 - MIT'));
    expect(text).toContain('Zeta licence text');
    expect(text).toContain('(The package does not ship a separate licence file.)');
  });
});
