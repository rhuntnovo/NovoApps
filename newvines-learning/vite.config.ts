import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
export default defineConfig({ publicDir:process.env.VITE_LEARNING_API?false:'public', plugins: [preact()], resolve: { dedupe: ['preact'] } });
