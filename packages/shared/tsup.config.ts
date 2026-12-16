import { defineConfig } from 'tsup';

export default defineConfig({
  entry: [
    'src/index.ts',
    'src/higherLower/loader.ts',
    'src/higherLower/allCategories.ts',
    'src/higherLower/categories/*.ts',
    'src/flagCapital/index.ts',
  ],
  format: ['esm', 'cjs'],
  dts: true,
  clean: true,
  sourcemap: true,
  splitting: true,
});
