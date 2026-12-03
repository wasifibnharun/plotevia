export const APP_NAME = 'PlotLab';
export const APP_TAGLINE = 'Scientific graphing, made simple.';
export const APP_VERSION = '1.1.0';
export const SCHEMA_VERSION = 1 as const;
export const APP_IDENTIFIER = 'plotlab' as const;

/**
 * Keep null until the public GitHub repository URL is verified and set by the owner.
 * While null, the UI hides the GitHub link instead of rendering a dead URL.
 */
export const REPO_URL: string | null = null;

export const PRIVACY_STATEMENT =
  'PlotLab runs entirely in your browser. Files you open or paste, and your projects, are processed on your device and never uploaded. Autosave uses your browser\'s storage (IndexedDB) on this device only. The site is served as static files by Cloudflare Pages; like any web host, Cloudflare receives standard request information (such as IP address and browser type) when you load the site. PlotLab itself adds no analytics, cookies or trackers.';
