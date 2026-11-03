import { afterEach, describe, expect, it, vi } from "vitest";
import { LoadStatus } from "#lib/constants/academic.ts";
import {
  ApiPath,
  observationAssignmentPath,
  observationCancelPath,
  observationCompletePath,
  observationDraftPath,
  observationListPath,
  observationPublishPath,
  ObservationQuery,
  studentFedcHistoryPath,
  studentSupportTeachersPath,
} from "#lib/constants/api.ts";
import { FedcRating } from "#lib/constants/observation.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { ASSIGNMENT_ID, STUDENT_ID, assignmentItem, definitionItem, detailItem, fedcResult, listOf } from "./observation-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

const api = await import("#lib/api/observation-api.ts");

afterEach(() => {
  vi.unstubAllGlobals();
});

const initOf = (fetch: ReturnType<typeof vi.fn>) => (fetch.mock.calls[0] as unknown as [string, RequestInit])[1];
const ANSWERS = { expected_version: 0, observation_date: "2026-11-03", notes: null, responses: [{ item_id: "a", rating: FedcRating.ALWAYS }] };

describe("observation paths", () => {
  it("point at the lists, one assignment and its actions", () => {
    expect(observationAssignmentPath("a b")).toBe("/api/observation-assignments/a%20b");
    expect(observationDraftPath(ASSIGNMENT_ID)).toBe(`/api/observation-assignments/${ASSIGNMENT_ID}/fedc`);
    expect(observationCompletePath(ASSIGNMENT_ID)).toBe(`/api/observation-assignments/${ASSIGNMENT_ID}/fedc/complete`);
    expect(observationCancelPath(ASSIGNMENT_ID)).toBe(`/api/observation-assignments/${ASSIGNMENT_ID}/cancel`);
    expect(observationPublishPath("d")).toBe("/api/observation-definitions/d/publish");
    expect(studentSupportTeachersPath(STUDENT_ID)).toBe(`/api/students/${STUDENT_ID}/support-teachers`);
    expect(studentFedcHistoryPath(STUDENT_ID)).toBe(`/api/students/${STUDENT_ID}/fedc-observations`);
  });

  it("leaves empty filters out of the list path", () => {
    expect(observationListPath({ [ObservationQuery.STATUS]: "", [ObservationQuery.PAGE]: "2" })).toBe("/api/observation-assignments?page=2");
  });
});

describe("reading", () => {
  it("returns what the server sent, checked against its shape", async () => {
    mockApi({ [observationListPath({ [ObservationQuery.PAGE]: "1" })]: [ok(listOf([assignmentItem()]))], [ApiPath.OBSERVATION_DEFINITIONS]: [ok([definitionItem()])] });

    const list = await api.fetchObservations({ [ObservationQuery.PAGE]: "1" });
    expect(list.status === LoadStatus.OK && list.data.items).toHaveLength(1);
    const definitions = await api.fetchObservationDefinitions();
    expect(definitions.status === LoadStatus.OK && definitions.data[0]?.key).toBe("fedc-sample");
  });

  it("reports an answer that does not match as unavailable", async () => {
    mockApi({ [observationAssignmentPath(ASSIGNMENT_ID)]: [ok({ id: "nope" })] });
    expect((await api.fetchObservation(ASSIGNMENT_ID)).status).toBe(LoadStatus.UNAVAILABLE);
  });

  it.each([
    [403, LoadStatus.FORBIDDEN],
    [404, LoadStatus.NOT_FOUND],
    [500, LoadStatus.UNAVAILABLE],
  ])("maps %i to %s", async (status, expected) => {
    mockApi({ [observationAssignmentPath(ASSIGNMENT_ID)]: [{ status, body: {} }] });
    expect((await api.fetchObservation(ASSIGNMENT_ID)).status).toBe(expected);
  });

  it("reads the detail of one observation", async () => {
    mockApi({ [observationAssignmentPath(ASSIGNMENT_ID)]: [ok(detailItem({ fedc: fedcResult() }))] });
    const result = await api.fetchObservation(ASSIGNMENT_ID);
    expect(result.status === LoadStatus.OK && result.data.fedc?.total_score).toBe(3);
  });
});

describe("saving", () => {
  it("sends the draft as PUT with the version and returns the result", async () => {
    const fetch = mockApi({ [observationDraftPath(ASSIGNMENT_ID)]: [ok(fedcResult())] });
    const result = await api.saveFedcDraft(ASSIGNMENT_ID, ANSWERS);

    expect(initOf(fetch).method).toBe("PUT");
    expect(JSON.parse(String(initOf(fetch).body))).toEqual(ANSWERS);
    expect(result).toEqual({ status: LoadStatus.OK, data: fedcResult() });
  });

  it("sends completion as POST", async () => {
    const fetch = mockApi({ [observationCompletePath(ASSIGNMENT_ID)]: [ok(fedcResult())] });
    await api.completeFedc(ASSIGNMENT_ID, ANSWERS);
    expect(initOf(fetch).method).toBe("POST");
  });

  it("separates a refusal, a conflict and a missing right", async () => {
    mockApi({ [observationDraftPath(ASSIGNMENT_ID)]: [{ status: 400, body: { errors: "Bad" } }, { status: 409, body: { errors: "Changed" } }, { status: 403, body: {} }] });
    expect(await api.saveFedcDraft(ASSIGNMENT_ID, ANSWERS)).toEqual({ status: LoadStatus.INVALID, message: "Bad" });
    expect(await api.saveFedcDraft(ASSIGNMENT_ID, ANSWERS)).toEqual({ status: LoadStatus.CONFLICT, message: "Changed" });
    expect(await api.saveFedcDraft(ASSIGNMENT_ID, ANSWERS)).toEqual({ status: LoadStatus.FORBIDDEN });
  });

  it("creates an assignment with 201 and cancels with a reason", async () => {
    const fetch = mockApi({
      [ApiPath.OBSERVATION_ASSIGNMENTS]: [{ status: 201, body: { data: assignmentItem() } }],
      [observationCancelPath(ASSIGNMENT_ID)]: [ok(assignmentItem())],
    });
    const created = await api.assignObservation({ student_id: STUDENT_ID, definition_id: "d", assigned_to_person_id: "p", due_date: "2026-11-20", notes: null });
    expect(created.status).toBe(LoadStatus.OK);
    await api.cancelObservation(ASSIGNMENT_ID, "Left");
    expect(JSON.parse(String((fetch.mock.calls[1] as unknown as [string, RequestInit])[1].body))).toEqual({ reason: "Left" });
  });

  it("creates and publishes an instrument", async () => {
    mockApi({
      [ApiPath.OBSERVATION_DEFINITIONS]: [{ status: 201, body: { data: definitionItem({ published: false }) } }],
      [observationPublishPath(definitionItem().id)]: [ok(definitionItem())],
    });
    const created = await api.createDefinition({ key: "k", type: "FEDC" as never, title: "T", body: definitionItem().body });
    expect(created.status === LoadStatus.OK && created.data.published).toBe(false);
    const published = await api.publishDefinition(definitionItem().id);
    expect(published.status === LoadStatus.OK && published.data.published).toBe(true);
  });
});
