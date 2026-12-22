import { defineConfig } from 'tsup';

export default defineConfig((options) => ({
  entry: [
    'src/index.ts',
    'src/higherLower/loader.ts',
    'src/higherLower/allCategories.ts',
    'src/higherLower/categories/*.ts',
    'src/flagCapital/index.ts',
  ],
  format: ['esm', 'cjs'],
  dts: true,
  clean: !options.watch,
  sourcemap: true,
  splitting: true,
}));
