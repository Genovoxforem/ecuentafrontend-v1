// Caches kept in memory by a module (the shared user list, ...) register how to empty themselves here. The tests empty all of them before each test, and
// this file imports nothing, so the test setup can use it without loading the app's modules before a test file's own mocks are in place.
const resets: Array<() => void> = []

export function registerCacheReset(reset: () => void): void {
  resets.push(reset)
}

export function resetAllCaches(): void {
  for (const reset of resets) reset()
}
