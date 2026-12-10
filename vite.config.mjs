import {readFileSync} from 'node:fs';
import {defineConfig} from 'vite';
import tailwindcss from '@tailwindcss/vite';

const {version} = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

export default defineConfig({
  plugins: [tailwindcss()],
  esbuild: {jsx: 'automatic'},
  // M4: the running build shows its own version, so a bug report can name it.
  define: {__APP_VERSION__: JSON.stringify(version)},
});
