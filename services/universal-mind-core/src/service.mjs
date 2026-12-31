/**
 * Portable Universal Mind application service.
 *
 * Runtime-neutral Web Request/Response API. Authentication and persistence are
 * injected by the deployment; this module has no Base44, cloud, or AI SDK imports.
 * It deliberately fails closed when authentication or repository adapters are absent.
 */
const JSON_HEADERS = Object.freeze({
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
});

const json = (body, status = 200, extra = {}) =>
  new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...extra } });

const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);
const isText = value => typeof value === "string" && value.trim().length > 0;
const idPattern = /^[A-Za-z0-9_-]{8,100}$/;

function parseBoundedJson(raw, maxBytes) {
  if (new TextEncoder().encode(raw).byteLength > maxBytes) {
    const error = new Error("REQUEST_TOO_LARGE"); error.status = 413; throw error;
  }
  try {
    const value = JSON.parse(raw);
    if (!isRecord(value)) throw new Error("INVALID_REQUEST");
    return value;
  } catch (error) {
    if (error.status) throw error;
    const invalid = new Error("INVALID_JSON"); invalid.status = 400; throw invalid;
  }
}

function validateMemory(input) {
  if (!isRecord(input)) return "MEMORY_REQUIRED";
  if (!isText(input.memoryId) || !idPattern.test(input.memoryId)) return "MEMORY_ID_INVALID";
  if (!isText(input.title) || input.title.trim().length > 180) return "MEMORY_TITLE_INVALID";
  if (!isText(input.content) || input.content.length > 20000) return "MEMORY_CONTENT_INVALID";
  if (!["fact", "decision", "preference", "research", "evidence", "procedure"].includes(input.kind)) return "MEMORY_KIND_INVALID";
  if (!["INTERNAL", "CONFIDENTIAL", "RESTRICTED"].includes(input.classification ?? "INTERNAL")) return "CLASSIFICATION_INVALID";
  return null;
}

function validateTask(input) {
  if (!isRecord(input)) return "TASK_REQUIRED";
  if (!isText(input.taskId) || !idPattern.test(input.taskId)) return "TASK_ID_INVALID";
  if (!isText(input.title) || input.title.trim().length > 180) return "TASK_TITLE_INVALID";
  if (!isText(input.objective) || input.objective.length > 8000) return "TASK_OBJECTIVE_INVALID";
  if (!Array.isArray(input.acceptanceCriteria) || input.acceptanceCriteria.length < 1 ||
      input.acceptanceCriteria.length > 30 ||
      input.acceptanceCriteria.some(x => !isText(x) || x.length > 500)) return "ACCEPTANCE_CRITERIA_INVALID";
  // The core never grants operational authority to tasks.
  if (input.operationalEligible !== undefined && input.operationalEligible !== false) return "TASK_MUST_BE_NON_OPERATIONAL";
  return null;
}

function validateEvent(input) {
  if (!isRecord(input)) return "EVENT_REQUIRED";
  if (!isText(input.eventId) || !idPattern.test(input.eventId)) return "EVENT_ID_INVALID";
  if (!isText(input.type) || input.type.length > 100) return "EVENT_TYPE_INVALID";
  if (!isText(input.summary) || input.summary.length > 4000) return "EVENT_SUMMARY_INVALID";
  if (!["project", "restricted"].includes(input.sensitivity ?? "project")) return "SENSITIVITY_INVALID";
  return null;
}

export function createUniversalMindService({
  ownerPrincipalId,
  authenticate,
  repository,
  clock = () => new Date().toISOString(),
}) {
  if (!isText(ownerPrincipalId)) throw new TypeError("OWNER_PRINCIPAL_REQUIRED");
  if (typeof authenticate !== "function") throw new TypeError("AUTHENTICATION_ADAPTER_REQUIRED");
  const requiredMethods = ["list", "create"];
  if (!repository || requiredMethods.some(method => typeof repository[method] !== "function")) {
    throw new TypeError("PERSISTENCE_ADAPTER_INCOMPLETE");
  }

  async function authorize(request) {
    let principal;
    try { principal = await authenticate(request); }
    catch { return { response: json({ error: "AUTHENTICATION_UNAVAILABLE" }, 503) }; }
    if (!principal || principal.authenticated !== true || !isText(principal.principalId)) {
      return { response: json({ error: "UNAUTHORIZED" }, 401) };
    }
    if (principal.principalId !== ownerPrincipalId) {
      return { response: json({ error: "OWNER_AUTHORIZATION_REQUIRED" }, 403) };
    }
    return { principal };
  }

  async function handle(request) {
    if (!(request instanceof Request)) return json({ error: "REQUEST_REQUIRED" }, 400);
    const url = new URL(request.url);
    if (url.pathname === "/health" && request.method === "GET") {
      return json({ status: "ok", service: "universal-mind-core", persistence: "adapter-injected", authentication: "adapter-injected" });
    }
    if (!url.pathname.startsWith("/v1/")) return json({ error: "NOT_FOUND" }, 404);
    if (!["GET", "POST"].includes(request.method)) return json({ error: "METHOD_NOT_ALLOWED" }, 405, { allow: "GET, POST" });

    const authorization = await authorize(request);
    if (authorization.response) return authorization.response;
    const ownerId = authorization.principal.principalId;
    const match = url.pathname.match(/^\/v1\/(memories|tasks|events)$/);
    if (!match) return json({ error: "NOT_FOUND" }, 404);
    const collection = match[1];

    try {
      if (request.method === "GET") {
        const limitParam = Number(url.searchParams.get("limit") ?? 50);
        const limit = Number.isInteger(limitParam) ? Math.min(100, Math.max(1, limitParam)) : 50;
        const items = await repository.list({ ownerId, collection, limit });
        return json({ items, count: items.length, ownerScope: "PRIVATE" });
      }

      const body = parseBoundedJson(await request.text(), 24000);
      const input = body.item;
      const validationError = collection === "memories"
        ? validateMemory(input)
        : collection === "tasks" ? validateTask(input) : validateEvent(input);
      if (validationError) return json({ error: validationError }, 400);

      const record = Object.freeze({
        ...input,
        ownerId,
        createdAt: clock(),
        ...(collection === "memories" ? { egressPolicy: "LOCAL_ONLY", status: "ACTIVE" } : {}),
        ...(collection === "tasks" ? { status: "OPEN", operationalEligible: false } : {}),
      });
      const created = await repository.create({ ownerId, collection, record });
      return json({ item: created, persisted: true, ownerScope: "PRIVATE" }, 201);
    } catch (error) {
      if (error?.status === 413 || error?.status === 400) return json({ error: error.message }, error.status);
      if (error?.code === "DUPLICATE_RECORD") return json({ error: "DUPLICATE_RECORD" }, 409);
      // Do not leak database errors, SQL, or secrets to clients.
      return json({ error: "SERVICE_UNAVAILABLE" }, 503);
    }
  }

  return Object.freeze({ handle });
}
