import { register } from "node:module";

register(new URL("./news-resolver.mjs", import.meta.url).href, import.meta.url);
