import { register } from "node:module";

register(new URL("./catchup-resolver.mjs", import.meta.url).href, import.meta.url);
