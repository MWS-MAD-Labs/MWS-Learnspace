import { cookieOf, jwksResponse, login, logout, refresh, restore, safeReturn } from "./hub";
import { handleCentral } from "./central-api";
import { ACTOR_COOKIE, DEV_STACK_HOST, DEV_STACK_PORT, StackPath } from "./constants";
import { actorById } from "./actors";
import { loadKeys } from "./keys";
import { pickerPage, scenariosPage } from "./pages";
import { runScenario } from "./scenarios";
import { DevWorld } from "./world";

export type DevStackOptions = { port?: number; host?: string; keyFile?: string; world?: DevWorld };

export type DevStack = { url: string; world: DevWorld; stop: () => void };

// One small server that plays both Hub (sign in, JWKS, refresh) and Central (/api/internal/*) for local testing.
export async function startDevStack(options: DevStackOptions = {}): Promise<DevStack> {
  const world = options.world ?? new DevWorld();
  const keys = await loadKeys(options.keyFile);

  const server = Bun.serve({
    port: options.port ?? DEV_STACK_PORT,
    hostname: options.host ?? DEV_STACK_HOST,
    async fetch(request) {
      const url = new URL(request.url);

      const central = handleCentral(request, url, world);
      if (central) return central;

      switch (url.pathname) {
        case StackPath.HOME:
          return pickerPage(safeReturn(url.searchParams.get("return")), actorById(cookieOf(request, ACTOR_COOKIE) ?? "") ?? null);
        case StackPath.JWKS:
          return jwksResponse(keys);
        case StackPath.LOGIN:
          return login(request, keys);
        case StackPath.RESTORE:
          return restore(request, keys);
        case StackPath.REFRESH:
          return refresh(request, keys);
        case StackPath.LOGOUT:
          return logout();
        case StackPath.SCENARIOS: {
          if (request.method !== "POST") return scenariosPage(world, url.searchParams.get("message"));
          const form = await request.formData();
          const message = runScenario(world, String(form.get("scenario") ?? "")) ?? "Unknown scenario.";
          return new Response(null, { status: 302, headers: { Location: `${StackPath.SCENARIOS}?message=${encodeURIComponent(message)}` } });
        }
        default:
          return new Response("Not found", { status: 404 });
      }
    },
  });

  return { url: `http://${server.hostname}:${server.port}`, world, stop: () => void server.stop(true) };
}

