import { registerHooks } from "node:module";
import { existsSync } from "node:fs";

const root = new URL("../../", import.meta.url);
const aliases = { "@/": "src/", "@shared/": "shared/src/", "@backend/": "backend/src/" };

// Resolve the app's TypeScript aliases and extensionless imports in Node tests and scripts only.
registerHooks({
  resolve(name, context, next) {
    const alias = Object.keys(aliases).find((prefix) => name.startsWith(prefix));
    if (alias || (context.parentURL?.endsWith(".ts") && name.startsWith("."))) {
      const url = alias ? new URL(aliases[alias] + name.slice(alias.length), root) : new URL(name, context.parentURL);
      for (const suffix of [".ts", "/index.ts"]) {
        if (existsSync(new URL(url.href + suffix))) return next(url.href + suffix, context);
      }
    }
    return next(name, context);
  },
});
