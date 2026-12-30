/// <reference types="vite/client" />

// The portable server lives at /. The standalone demo shares its assets with the Pages site.
export const publicPath = import.meta.env.BASE_URL
export const demoSite = import.meta.env.MODE === 'pages'
