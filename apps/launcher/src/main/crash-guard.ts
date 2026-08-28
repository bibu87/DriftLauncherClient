// Installed before any other local module so that a failure while a module is
// being evaluated does not kill the process silently.
//
// Electron's default behaviour for an uncaught exception in the main process is
// to terminate. When that happens during startup — before a BrowserWindow
// exists — the launcher appears in the task list for an instant and then
// vanishes, with nothing to go on. Microsoft Store certification reported
// exactly this for 0.0.7 ("the product crashes at launch") after the
// steamworks.js native module failed to load on an image without the VC++
// runtime.
//
// Keeping the process alive lets the window open and the UI report the failure
// through the paths it already has (a Steam init failure, for instance, reaches
// the login screen as "Steam not available"). This is a backstop, not a fix for
// whatever threw.

import { app } from 'electron'

function describe(err: unknown): string {
  if (err instanceof Error) return err.stack ?? `${err.name}: ${err.message}`
  return String(err)
}

process.on('uncaughtException', (err) => {
  console.error('[crash-guard] uncaughtException:', describe(err))
})

process.on('unhandledRejection', (reason) => {
  console.error('[crash-guard] unhandledRejection:', describe(reason))
})

// A dead renderer leaves a blank frame; say so rather than leaving the window
// empty with no explanation in the log.
app.on('render-process-gone', (_event, _contents, details) => {
  console.error('[crash-guard] render-process-gone:', details.reason, details.exitCode)
})
