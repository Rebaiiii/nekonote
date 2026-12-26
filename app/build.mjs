// Makes the app for this computer, in app/dist. For another system: node build.mjs win32 x64
import { packager } from "@electron/packager";
import path from "node:path";
const dir = import.meta.dirname, [platform = process.platform, arch = process.arch] = process.argv.slice(2);
const [out] = await packager({
  dir, out: path.join(dir, "dist"), overwrite: true, platform, arch, name: "Nekonote", appBundleId: "dev.nekonote.app", appCategoryType: "public.app-category.developer-tools",
  icon: path.join(dir, "assets", "icon"), extraResource: [path.join(dir, "../public/nekonote.mjs")], ignore: [/^\/dist/, /^\/build\.mjs$/, /^\/node_modules/], prune: false,
  osxSign: platform === "darwin" ? { identity: "-", identityValidation: false, optionsForFile: () => ({ hardenedRuntime: false }) } : undefined,
});
console.log(`Ready: ${out}`);
