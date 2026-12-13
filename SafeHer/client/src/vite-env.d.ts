/// <reference types="vite/client" />

// Build-time environment variables the client reads. All are optional and
// PUBLIC (they ship in the bundle) — never put secrets in VITE_* vars.
interface ImportMetaEnv {
  // Absolute API base for non-same-origin builds (e.g. packaged Android).
  readonly VITE_API_BASE?: string;
  // Absolute Socket.IO URL for non-same-origin builds.
  readonly VITE_SOCKET_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
