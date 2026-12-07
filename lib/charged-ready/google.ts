// Charged & Ready — read-only Google client (Chrome Management telemetry +
// Admin SDK Directory). Service-account JWT signed with node:crypto, no SDK.
//
// Env: GOOGLE_CR_SA_KEY = the service-account JSON key (raw JSON or base64 of it).
// Per school (cr_school_configs): Google customer ID, student OUs, and an
// optional admin to impersonate when the school connects through domain-wide
// delegation instead of assigning the read-only role to the service account.
// Only GET requests are ever made, and only these two read-only scopes are requested.
import crypto from "crypto";

const SCOPES = [
  "https://www.googleapis.com/auth/chrome.management.telemetry.readonly",
  "https://www.googleapis.com/auth/admin.directory.device.chromeos.readonly",
];

type ServiceAccountKey = { client_email: string; private_key: string };

export function googleKeyConfigured(): boolean {
  return !!process.env.GOOGLE_CR_SA_KEY;
}

function loadKey(): ServiceAccountKey {
  const raw = process.env.GOOGLE_CR_SA_KEY;
  if (!raw) throw new Error("GOOGLE_CR_SA_KEY is not set");
  const text = raw.trim().startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
  const key = JSON.parse(text);
  if (!key.client_email || !key.private_key) throw new Error("GOOGLE_CR_SA_KEY is not a service-account key");
  return { client_email: key.client_email, private_key: String(key.private_key).replace(/\\n/g, "\n") };
}

function b64url(input: Buffer | string) {
  return Buffer.from(input).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
}

export function buildAssertion(key: ServiceAccountKey, subject?: string | null, now = Math.floor(Date.now() / 1000)): string {
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(
    JSON.stringify({
      iss: key.client_email,
      ...(subject ? { sub: subject } : {}),
      scope: SCOPES.join(" "),
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    })
  );
  const signature = crypto.createSign("RSA-SHA256").update(`${header}.${claims}`).sign(key.private_key);
  return `${header}.${claims}.${b64url(signature)}`;
}

export async function getAccessToken(subject?: string | null): Promise<string> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: buildAssertion(loadKey(), subject),
    }),
    cache: "no-store",
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.access_token) {
    throw new Error(`Google sign-in failed (${res.status}): ${body.error ?? ""} ${body.error_description ?? ""}`.trim());
  }
  return body.access_token as string;
}

/** GET with retry on rate limits / transient errors. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function googleGet(token: string, url: string): Promise<any> {
  let lastErr = "";
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(url, { headers: { authorization: `Bearer ${token}` }, cache: "no-store" });
    if (res.ok) return res.json();
    const text = await res.text().catch(() => "");
    lastErr = `${res.status} ${text.slice(0, 300)}`;
    if (res.status !== 429 && res.status < 500) break;
    await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
  }
  throw new Error(`Google request failed: ${lastErr}`);
}

export type DirectoryDevice = {
  deviceId: string;
  serialNumber?: string;
  annotatedAssetId?: string;
  annotatedUser?: string;
  model?: string;
  orgUnitPath?: string;
  status?: string;
  lastSync?: string;
  recentUsers?: { email?: string; type?: string }[];
};

/** Every Chromebook under the student OU (and its sub-OUs). */
export async function listStudentDevices(token: string, customerId: string, orgUnitPath: string): Promise<DirectoryDevice[]> {
  const out: DirectoryDevice[] = [];
  let pageToken = "";
  do {
    const q = new URLSearchParams({
      orgUnitPath,
      includeChildOrgunits: "true",
      projection: "FULL",
      maxResults: "200",
      fields:
        "nextPageToken,chromeosdevices(deviceId,serialNumber,annotatedAssetId,annotatedUser,model,orgUnitPath,status,lastSync,recentUsers)",
    });
    if (pageToken) q.set("pageToken", pageToken);
    const page = await googleGet(
      token,
      `https://admin.googleapis.com/admin/directory/v1/customer/${encodeURIComponent(customerId)}/devices/chromeos?${q}`
    );
    out.push(...(page.chromeosdevices ?? []));
    pageToken = page.nextPageToken ?? "";
  } while (pageToken);
  return out;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type TelemetryDevice = { deviceId: string; serialNumber?: string; batteryInfo?: any[]; batteryStatusReport?: any[] };

/** Battery telemetry for the whole fleet since `since` (filtered to students by the caller). */
export async function listBatteryTelemetry(token: string, customerId: string, since: Date): Promise<TelemetryDevice[]> {
  const out: TelemetryDevice[] = [];
  let pageToken = "";
  do {
    const q = new URLSearchParams({
      readMask: "deviceId,serialNumber,batteryInfo,batteryStatusReport",
      filter: `reports_timestamp>="${since.toISOString()}"`,
      pageSize: "1000",
    });
    if (pageToken) q.set("pageToken", pageToken);
    const page = await googleGet(
      token,
      `https://chromemanagement.googleapis.com/v1/customers/${encodeURIComponent(customerId)}/telemetry/devices?${q}`
    );
    out.push(...(page.devices ?? []));
    pageToken = page.nextPageToken ?? "";
  } while (pageToken);
  return out;
}
