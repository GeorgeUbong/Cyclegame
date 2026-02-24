import { defineConfig } from 'vite';

export default defineConfig({
  // This tells Vite: "If you see a .glb file, don't try to read it as code!"
  assetsInclude: ['**/*.glb']
});