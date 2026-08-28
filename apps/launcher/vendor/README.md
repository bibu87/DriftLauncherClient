# Vendored redistributables

## `vcruntime140.dll`

The `steamworks.js` native module (`steamworksjs.win32-x64-msvc.node`) imports
`VCRUNTIME140.dll`. Electron itself does not — it links its CRT statically — so
this is the launcher's only dependency on the Visual C++ runtime, and a machine
without the VC++ 2015–2022 redistributable cannot load the module at all.

Shipping the DLL app-local removes that dependency. This matters most for the
Microsoft Store build, which cannot run an installer: Store certification failed
0.0.7 with "the product crashes at launch" on a clean OS image for exactly this
reason. Note that the `Microsoft.VCLibs.140.00.UWPDesktop` framework package does
*not* solve it — it provides the UWP-suffixed variants (`vcruntime140_app.dll`),
which do not satisfy an import of `VCRUNTIME140.dll`.

The DLL is placed both next to the executable and next to the `.node` binary in
`resources/app.asar.unpacked/...`. The second copy is the load-bearing one:
Node opens addons with `LOAD_WITH_ALTERED_SEARCH_PATH`, which searches the
addon's own directory in place of the executable's.

Only `vcruntime140.dll` is needed. It imports nothing but `kernel32` and the
`api-ms-win-crt-*` UCRT stubs, which are in-box from Windows 10 1709 onward
(the package targets 10.0.17763 as its minimum).

**Provenance:** Visual Studio 2022 Build Tools redistributable,
`VC/Redist/MSVC/14.44.35112/x64/Microsoft.VC143.CRT/vcruntime140.dll`.
Redistributed under the Visual Studio redistributable licence terms, which
permit app-local deployment of the object-code form.
