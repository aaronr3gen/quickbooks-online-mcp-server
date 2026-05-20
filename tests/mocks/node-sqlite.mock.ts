// Minimal stub for node:sqlite used only during Jest compilation.
// The actual store is fully mocked in service tests; this file
// just satisfies ts-jest's import resolution.

export class DatabaseSync {
  constructor(_path: string) {}
  exec(_sql: string): void {}
  prepare(_sql: string) {
    return {
      run: (..._args: unknown[]) => ({ changes: 0, lastInsertRowid: 0 }),
      get: (..._args: unknown[]) => undefined,
    };
  }
}
