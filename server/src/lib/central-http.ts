import { CENTRAL_TIMEOUT_MS, type CentralPath, type StudentHealthPath } from "../constants/central";
import { env } from "./env";

export class CentralUnavailableError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
  }
}

// Small client for Central endpoints that CentralDataClient does not cover.
export class CentralHttpClient {
  static async get(path: CentralPath | StudentHealthPath, query: Record<string, number> = {}): Promise<unknown> {
    const search = new URLSearchParams(Object.entries(query).map(([key, value]): [string, string] => [key, String(value)]));
    const url = `${env.CENTRAL_API_BASE_URL}/api/internal${path}${search.size > 0 ? `?${search}` : ""}`;
    let response: Response;
    try {
      response = await fetch(url, {
        headers: {
          Authorization: `Bearer ${env.CENTRAL_API_TOKEN}`,
          Accept: "application/json",
          ...(env.CENTRAL_ORGANIZATION_ID ? { "x-central-organization-id": env.CENTRAL_ORGANIZATION_ID } : {}),
        },
        signal: AbortSignal.timeout(CENTRAL_TIMEOUT_MS),
      });
    } catch (error) {
      throw new CentralUnavailableError(`Central ${path} unreachable: ${String(error)}`);
    }

    if (!response.ok) throw new CentralUnavailableError(`Central ${path} answered ${response.status}`, response.status);

    try {
      return await response.json();
    } catch {
      throw new CentralUnavailableError(`Central ${path} answered without JSON`);
    }
  }
}
