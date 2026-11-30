import {defineConfig} from 'vite';
import tailwind from '@tailwindcss/vite';
export default defineConfig({
  plugins:[tailwind()],
  build:{
    rolldownOptions:{
      onwarn(warning, warn){
        if(warning.code==='MODULE_LEVEL_DIRECTIVE'&&warning.message.includes('framer-motion'))return;
        warn(warning);
      }
    }
  }
});
