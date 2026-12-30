import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Relative addresses, because the finished page is opened from the disk.
export default defineConfig({ base: './', plugins: [react()] });
