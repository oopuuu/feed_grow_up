export interface AppServerOptions {
  dataDir?: string;
  distDir?: string;
  passcode?: string;
}

export interface AppServerInstance {
  server: unknown;
  db: { dataDir: string; close: () => void };
  start: (port?: number, host?: string) => Promise<{ port: number } | string | null>;
  stop: () => Promise<void>;
}

export function createAppServer(options?: AppServerOptions): AppServerInstance;
