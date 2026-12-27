import { registerHooks } from "node:module";
import { existsSync } from "node:fs";

// Resolve the app's TypeScript alias and extensionless imports in Node tests only.
registerHooks({
  resolve(name, context, next) {
    const alias = name.startsWith("@/");
    if (alias || (context.parentURL?.endsWith(".ts") && name.startsWith("."))) {
      const url = alias ? new URL("../../src/" + name.slice(2), import.meta.url)
        : new URL(name, context.parentURL);
      for (const suffix of [".ts", "/index.ts"]) {
        if (existsSync(new URL(url.href + suffix))) return next(url.href + suffix, context);
      }
    }
    return next(name, context);
  },
});
