import { createApp } from "./app/router.tsx";
import type { Env } from "./app/source.ts";

let app: ReturnType<typeof createApp> | undefined;

export default {
  async fetch(request, env) {
    app ??= createApp(env);
    try {
      return await app.fetch(request);
    } catch (error) {
      console.error(error);
      return new Response("Noe gikk galt.", { status: 500 });
    }
  },
} satisfies ExportedHandler<Env>;
