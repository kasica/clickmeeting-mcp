/**
 * Minimal HTTP client for the ClickMeeting REST API (v1).
 *
 * Auth: every request carries the `X-Api-Key` header. The key is read from the
 * CLICKMEETING_API_KEY environment variable — never passed as a tool argument
 * and never logged.
 *
 * Content types:
 *  - application/x-www-form-urlencoded for writes such as conference setup,
 *    registration and invitations.
 *  - multipart/form-data for file uploads.
 */

const BASE_URL = "https://api.clickmeeting.com/v1";
const REQUEST_TIMEOUT_MS = 15_000;

export class ClickMeetingError extends Error {
  constructor(
    public readonly status: number,
    public readonly statusText: string,
    public readonly body: unknown,
    public readonly url: string,
    public readonly method: string,
  ) {
    const bodyText =
      typeof body === "string" ? body : JSON.stringify(body, null, 2);
    super(
      `ClickMeeting API ${method} ${url} failed: ${status} ${statusText}\n${bodyText}`,
    );
    this.name = "ClickMeetingError";
  }
}

export class ClickMeetingClient {
  private readonly apiKey: string;

  constructor(apiKey?: string) {
    const key = apiKey ?? process.env.CLICKMEETING_API_KEY;
    if (!key) {
      throw new Error(
        "CLICKMEETING_API_KEY is not set. Provide the ClickMeeting API key via the CLICKMEETING_API_KEY environment variable.",
      );
    }
    this.apiKey = key;
  }

  private buildUrl(path: string): string {
    const clean = path.startsWith("/") ? path : `/${path}`;
    return `${BASE_URL}${clean}`;
  }

  private async parseResponse(res: Response): Promise<unknown> {
    const text = await res.text();
    if (!text) return null;
    const contentType = res.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      try {
        return JSON.parse(text);
      } catch {
        return text;
      }
    }
    // Some endpoints return JSON without a proper content-type header.
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }

  private async request(
    method: string,
    path: string,
    opts: { body?: BodyInit; headers?: Record<string, string>; signal?: AbortSignal } = {},
  ): Promise<unknown> {
    const url = this.buildUrl(path);
    const headers: Record<string, string> = {
      "X-Api-Key": this.apiKey,
      Accept: "application/json",
      ...opts.headers,
    };

    const requestTimeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
    const signal = opts.signal ? AbortSignal.any([opts.signal, requestTimeout]) : requestTimeout;
    const res = await fetch(url, {
      method,
      headers,
      body: opts.body,
      signal,
    });

    const parsed = await this.parseResponse(res);

    if (!res.ok) {
      throw new ClickMeetingError(
        res.status,
        res.statusText,
        parsed,
        url,
        method,
      );
    }
    return parsed;
  }

  get(path: string, signal?: AbortSignal): Promise<unknown> {
    return this.request("GET", path, { signal });
  }

  delete(path: string): Promise<unknown> {
    return this.request("DELETE", path);
  }

  putForm(path: string, fields: Record<string, string | number | boolean>): Promise<unknown> {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(fields)) {
      if (value === undefined || value === null) continue;
      params.append(key, String(value));
    }
    return this.request("PUT", path, {
      body: params.toString(),
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    });
  }

  postJson(path: string, body: unknown): Promise<unknown> {
    return this.request("POST", path, {
      body: JSON.stringify(body ?? {}),
      headers: { "Content-Type": "application/json" },
    });
  }

  putJson(path: string, body: unknown): Promise<unknown> {
    return this.request("PUT", path, {
      body: JSON.stringify(body ?? {}),
      headers: { "Content-Type": "application/json" },
    });
  }

  /**
   * POST with application/x-www-form-urlencoded. Accepts a flat record of
   * key -> value, where keys may already be bracketed (e.g. "registration[3]").
   */
  postForm(path: string, fields: Record<string, string | number | boolean>): Promise<unknown> {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(fields)) {
      if (value === undefined || value === null) continue;
      params.append(key, String(value));
    }
    return this.request("POST", path, {
      body: params.toString(),
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    });
  }

  /**
   * POST multipart/form-data. Used for file uploads. `file` is the raw bytes,
   * `filename` its name; extra text fields can be supplied alongside.
   */
  postMultipart(
    path: string,
    file: { data: Uint8Array<ArrayBuffer>; filename: string },
    fields: Record<string, string> = {},
  ): Promise<unknown> {
    const form = new FormData();
    for (const [key, value] of Object.entries(fields)) {
      form.append(key, value);
    }
    const blob = new Blob([file.data]);
    form.append("uploaded", blob, file.filename);
    return this.request("POST", path, { body: form });
  }
}
