/** The app's version (package.json) and build stamp, injected by Vite's `define`; see vite.config.ts. */
declare const __APP_VERSION__: string;
declare const __APP_BUILD__: string;

export const APP_VERSION: string = __APP_BUILD__
  ? `${__APP_VERSION__}+${__APP_BUILD__}`
  : __APP_VERSION__;
