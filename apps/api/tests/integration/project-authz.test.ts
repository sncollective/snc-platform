import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { Hono } from "hono";

import { auth } from "../../src/auth/auth.js";
import { db } from "../../src/db/connection.js";
import { calendarEvents } from "../../src/db/schema/calendar.schema.js";
import { creatorMembers, creatorProfiles } from "../../src/db/schema/creator.schema.js";
import { projects } from "../../src/db/schema/project.schema.js";
import { userRoles, users } from "../../src/db/schema/user.schema.js";
import { rootLogger } from "../../src/logging/logger.js";
import { errorHandler } from "../../src/middleware/error-handler.js";
import { calendarRoutes } from "../../src/routes/calendar.routes.js";
import { creatorEventRoutes } from "../../src/routes/creator-events.routes.js";
import { projectRoutes } from "../../src/routes/project.routes.js";

// Project authorization against real PostgreSQL: governance projects stay with the
// `stakeholder` org role, creator projects with the creator's `manageScheduling` permission,
// and a refused existing project is indistinguishable from a missing one. The route unit
// tests mock the permission service and the database, so they cannot show the SQL scope that
// keeps rows apart; this file does, on the established route-level harness: real users, roles,
// memberships, projects and timeline events, with only the Better Auth session lookup
// replaced to choose who is calling.

// ── Identifiers ──

const RUN_SUFFIX = randomUUID().slice(0, 8);

const CREATOR_A_ID = randomUUID();
const CREATOR_B_ID = randomUUID();

const OWNER_A_ID = randomUUID();
const EDITOR_A_ID = randomUUID();
const VIEWER_A_ID = randomUUID();
const OWNER_B_ID = randomUUID();
const OUTSIDER_ID = randomUUID();
const STAKEHOLDER_ID = randomUUID();
const STAKEHOLDER_OWNER_A_ID = randomUUID();
const ADMIN_ID = randomUUID();
const ADMIN_STAKEHOLDER_ID = randomUUID();

const USER_IDS = [
  OWNER_A_ID,
  EDITOR_A_ID,
  VIEWER_A_ID,
  OWNER_B_ID,
  OUTSIDER_ID,
  STAKEHOLDER_ID,
  STAKEHOLDER_OWNER_A_ID,
  ADMIN_ID,
  ADMIN_STAKEHOLDER_ID,
];

/** Older than any row the test users can reach, so it sorts ahead of them in the list. */
const OLD = new Date("2020-01-01T00:00:00.005Z");

// ── Callers ──

interface Caller {
  readonly label: string;
  readonly userId: string;
  readonly stakeholder: boolean;
  readonly admin: boolean;
  /** Creators whose team grants this caller `manageScheduling`. */
  readonly manageableCreatorIds: readonly string[];
}

const CALLERS = {
  ownerA: {
    label: "an owner with no org role",
    userId: OWNER_A_ID,
    stakeholder: false,
    admin: false,
    manageableCreatorIds: [CREATOR_A_ID],
  },
  editorA: {
    label: "an editor with no org role",
    userId: EDITOR_A_ID,
    stakeholder: false,
    admin: false,
    manageableCreatorIds: [CREATOR_A_ID],
  },
  ownerB: {
    label: "the other creator's owner",
    userId: OWNER_B_ID,
    stakeholder: false,
    admin: false,
    manageableCreatorIds: [CREATOR_B_ID],
  },
  stakeholderOwnerA: {
    label: "a stakeholder who also owns the creator",
    userId: STAKEHOLDER_OWNER_A_ID,
    stakeholder: true,
    admin: false,
    manageableCreatorIds: [CREATOR_A_ID],
  },
  stakeholder: {
    label: "a stakeholder on no creator team",
    userId: STAKEHOLDER_ID,
    stakeholder: true,
    admin: false,
    manageableCreatorIds: [],
  },
  viewerA: {
    label: "a viewer with no org role",
    userId: VIEWER_A_ID,
    stakeholder: false,
    admin: false,
    manageableCreatorIds: [],
  },
  outsider: {
    label: "a non-member with no org role",
    userId: OUTSIDER_ID,
    stakeholder: false,
    admin: false,
    manageableCreatorIds: [],
  },
  admin: {
    label: "an admin who is not a stakeholder",
    userId: ADMIN_ID,
    stakeholder: false,
    admin: true,
    manageableCreatorIds: [],
  },
  adminStakeholder: {
    label: "an admin who is also a stakeholder",
    userId: ADMIN_STAKEHOLDER_ID,
    stakeholder: true,
    admin: true,
    manageableCreatorIds: [],
  },
} satisfies Record<string, Caller>;

/** Whether a caller may reach a project by its tenant: governance by org role, creator by permission. */
const mayAccess = (caller: Caller, creatorId: string | null): boolean =>
  creatorId === null
    ? caller.stakeholder
    : caller.admin || caller.manageableCreatorIds.includes(creatorId);

// ── Seeded Projects ──

type FixtureKey = "governance" | "creatorA" | "creatorA2" | "creatorB";

/** Each seeded project's tenant, known before the rows exist. */
const FIXTURE_TENANTS: ReadonlyArray<readonly [FixtureKey, string | null]> = [
  ["governance", null],
  ["creatorA", CREATOR_A_ID],
  ["creatorA2", CREATOR_A_ID],
  ["creatorB", CREATOR_B_ID],
];

interface SeededProject {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly creatorId: string | null;
}

const seeded = new Map<FixtureKey, SeededProject>();

const fixture = (key: FixtureKey): SeededProject => {
  const project = seeded.get(key);
  if (project === undefined) throw new Error(`Fixture ${key} was not seeded`);
  return project;
};

const EVENT_IDS: string[] = [];

/**
 * Every caller and seeded project the caller may not reach. Each pair is one refused case,
 * so the table covers every refusal class rather than one example per class.
 */
const REFUSED_ACCESS = Object.values(CALLERS).flatMap((caller) =>
  FIXTURE_TENANTS.filter(([, creatorId]) => !mayAccess(caller, creatorId)).map(([key]) => ({
    callerLabel: caller.label,
    userId: caller.userId,
    key,
  })),
);

const ALLOWED_ACCESS = Object.values(CALLERS).flatMap((caller) =>
  FIXTURE_TENANTS.filter(([, creatorId]) => mayAccess(caller, creatorId)).map(([key]) => ({
    callerLabel: caller.label,
    userId: caller.userId,
    key,
  })),
);

const tenantOf = (key: FixtureKey): string | null => {
  const tenant = FIXTURE_TENANTS.find(([fixtureKey]) => fixtureKey === key);
  if (tenant === undefined) throw new Error(`Unknown fixture ${key}`);
  return tenant[1];
};

const seedProject = async (key: FixtureKey, createdAt: Date): Promise<void> => {
  const [row] = await db
    .insert(projects)
    .values({
      id: randomUUID(),
      name: `Project authz ${key}`,
      slug: `paz-${RUN_SUFFIX}-${key}`,
      description: "Project authorization fixture",
      creatorId: tenantOf(key),
      createdBy: STAKEHOLDER_ID,
      createdAt,
      updatedAt: createdAt,
    })
    .returning({
      id: projects.id,
      slug: projects.slug,
      name: projects.name,
      creatorId: projects.creatorId,
    });
  if (row === undefined) throw new Error(`Failed to seed ${key}`);
  seeded.set(key, row);
};

const seedEvent = async (
  projectId: string,
  creatorId: string | null,
  values: { title: string; startAt: Date; eventType: string },
): Promise<string> => {
  const id = randomUUID();
  await db.insert(calendarEvents).values({
    id,
    title: values.title,
    startAt: values.startAt,
    eventType: values.eventType,
    createdBy: STAKEHOLDER_ID,
    creatorId,
    projectId,
  });
  EVENT_IDS.push(id);
  return id;
};

/** A project a test may rename or delete instead of a seeded one. */
const insertMutableProject = async (creatorId: string | null): Promise<string> => {
  const id = randomUUID();
  await db.insert(projects).values({
    id,
    name: `Project authz mutable ${RUN_SUFFIX}`,
    slug: `paz-mutable-${id}`,
    createdBy: STAKEHOLDER_ID,
    creatorId,
  });
  return id;
};

// ── Database Reads ──

interface ProjectSnapshot {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly description: string;
  readonly completed: boolean;
  readonly completedAt: string | null;
  readonly updatedAt: string;
}

/** Every stored column a refused request could have changed. */
const snapshotProjects = async (ids: readonly string[]): Promise<ProjectSnapshot[]> => {
  const rows = await db
    .select({
      id: projects.id,
      name: projects.name,
      slug: projects.slug,
      description: projects.description,
      completed: projects.completed,
      completedAt: projects.completedAt,
      updatedAt: projects.updatedAt,
    })
    .from(projects)
    .where(inArray(projects.id, [...ids]))
    .orderBy(projects.id);
  return rows.map((row) => ({
    ...row,
    completedAt: row.completedAt?.toISOString() ?? null,
    updatedAt: row.updatedAt.toISOString(),
  }));
};

/**
 * The events attached to a project. A real delete orphans them (`project_id` becomes null),
 * which a refused delete must not do.
 */
const timelineOf = async (
  projectId: string,
): Promise<Array<{ id: string; projectId: string | null }>> =>
  db
    .select({ id: calendarEvents.id, projectId: calendarEvents.projectId })
    .from(calendarEvents)
    .where(eq(calendarEvents.projectId, projectId))
    .orderBy(calendarEvents.id);

const storedProjectIdsNamed = async (name: string): Promise<string[]> => {
  const rows = await db
    .select({ id: projects.id })
    .from(projects)
    .where(eq(projects.name, name));
  return rows.map((row) => row.id);
};

// ── App and Requests ──

type SessionResult = Awaited<ReturnType<typeof auth.api.getSession>>;

/** Choose who is calling; `null` sends no session. */
const signInAs = (userId: string | null): void => {
  const now = new Date();
  const session = vi.spyOn(auth.api, "getSession");
  if (userId === null) {
    session.mockResolvedValue(null as unknown as SessionResult);
    return;
  }
  session.mockResolvedValue({
    user: {
      id: userId,
      name: "Project authz test user",
      email: `project-authz-${userId}@example.test`,
      emailVerified: true,
      image: null,
      createdAt: now,
      updatedAt: now,
    },
    session: {
      id: randomUUID(),
      userId,
      token: randomUUID(),
      expiresAt: new Date(now.getTime() + 60_000),
      createdAt: now,
      updatedAt: now,
    },
  } as unknown as SessionResult);
};

const app = new Hono();
app.onError(errorHandler);
app.route("/api/calendar", calendarRoutes);
app.route("/api/creators", creatorEventRoutes);
app.route("/api/projects", projectRoutes);

const withJson = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

interface ListedProject {
  id: string;
  creatorId: string | null;
}

interface ProjectList {
  items: ListedProject[];
  nextCursor: string | null;
}

const listProjects = async (query = ""): Promise<Response> =>
  app.request(`/api/projects${query}`);

/** Every project a list query returns, following cursors to the last page. */
const listAllProjects = async (): Promise<ListedProject[]> => {
  const items: ListedProject[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < 100; page += 1) {
    const query = cursor === null ? "?limit=100" : `?limit=100&cursor=${encodeURIComponent(cursor)}`;
    const res = await listProjects(query);
    expect(res.status).toBe(200);
    const body = (await res.json()) as ProjectList;
    items.push(...body.items);
    cursor = body.nextCursor;
    if (cursor === null) return items;
  }
  throw new Error("The project list did not reach its last page");
};

/**
 * The unfiltered list holds every seeded project the caller may reach, none they may not, and
 * nothing outside their scope — whatever other rows the shared database holds.
 */
const expectListScope = async (caller: Caller): Promise<void> => {
  const items = await listAllProjects();
  const listedIds = items.map((item) => item.id);

  for (const project of seeded.values()) {
    expect(listedIds.includes(project.id), `seeded project ${project.slug}`).toBe(
      mayAccess(caller, project.creatorId),
    );
  }
  for (const item of items) {
    expect(mayAccess(caller, item.creatorId), `listed project ${item.id}`).toBe(true);
  }
};

const createProject = async (body: Record<string, unknown>): Promise<Response> =>
  app.request("/api/projects", withJson("POST", body));

/** `app.request()` settles synchronously or not depending on the handler; tests await it. */
type HonoResponse = Response | Promise<Response>;

interface RowRoute {
  readonly name: string;
  readonly request: (identifier: string) => HonoResponse;
}

const ROW_ROUTES: readonly RowRoute[] = [
  { name: "GET detail", request: (identifier) => app.request(`/api/projects/${identifier}`) },
  {
    name: "PATCH",
    request: (identifier) =>
      app.request(`/api/projects/${identifier}`, withJson("PATCH", { name: "Refused rename" })),
  },
  {
    name: "DELETE",
    request: (identifier) => app.request(`/api/projects/${identifier}`, { method: "DELETE" }),
  },
  {
    name: "GET events",
    request: (identifier) => app.request(`/api/projects/${identifier}/events`),
  },
];

/** A row route's answer to an identifier, as plain data safe to compare. */
const answer = async (
  route: RowRoute,
  identifier: string,
): Promise<{ status: number; body: unknown }> => {
  const res = await route.request(identifier);
  return { status: res.status, body: await res.json() };
};

// ── Lifecycle ──

let futureEventId: string;
let openTaskId: string;
let pastEventId: string;

beforeAll(async () => {
  const now = new Date();
  await db.insert(users).values(
    USER_IDS.map((id) => ({
      id,
      name: "Project authz test user",
      email: `project-authz-${id}@example.test`,
      emailVerified: true,
      createdAt: now,
      updatedAt: now,
    })),
  );
  await db.insert(creatorProfiles).values([
    { id: CREATOR_A_ID, displayName: "Project authz creator A" },
    { id: CREATOR_B_ID, displayName: "Project authz creator B" },
  ]);
  await db.insert(creatorMembers).values([
    { creatorId: CREATOR_A_ID, userId: OWNER_A_ID, role: "owner" },
    { creatorId: CREATOR_A_ID, userId: EDITOR_A_ID, role: "editor" },
    { creatorId: CREATOR_A_ID, userId: VIEWER_A_ID, role: "viewer" },
    { creatorId: CREATOR_A_ID, userId: STAKEHOLDER_OWNER_A_ID, role: "owner" },
    { creatorId: CREATOR_B_ID, userId: OWNER_B_ID, role: "owner" },
  ]);
  await db.insert(userRoles).values([
    { userId: STAKEHOLDER_ID, role: "stakeholder" },
    { userId: STAKEHOLDER_OWNER_A_ID, role: "stakeholder" },
    { userId: ADMIN_ID, role: "admin" },
    { userId: ADMIN_STAKEHOLDER_ID, role: "admin" },
    { userId: ADMIN_STAKEHOLDER_ID, role: "stakeholder" },
  ]);

  // The rows creator A's team may not reach are older than the rows they may.
  await seedProject("governance", OLD);
  await seedProject("creatorB", OLD);
  await seedProject("creatorA", now);
  await seedProject("creatorA2", new Date(now.getTime() + 1_000));

  const day = 24 * 60 * 60 * 1000;
  futureEventId = await seedEvent(fixture("creatorA").id, CREATOR_A_ID, {
    title: "Upcoming session",
    startAt: new Date(now.getTime() + 7 * day),
    eventType: "recording-session",
  });
  openTaskId = await seedEvent(fixture("creatorA").id, CREATOR_A_ID, {
    title: "Open task",
    startAt: new Date(now.getTime() - day),
    eventType: "task",
  });
  pastEventId = await seedEvent(fixture("creatorA").id, CREATOR_A_ID, {
    title: "Past session",
    startAt: new Date(now.getTime() - 2 * day),
    eventType: "recording-session",
  });
  for (const key of ["governance", "creatorB"] as const) {
    await seedEvent(fixture(key).id, tenantOf(key), {
      title: "Upcoming session",
      startAt: new Date(now.getTime() + 7 * day),
      eventType: "recording-session",
    });
  }
});

beforeEach(() => {
  // Every refusal is logged; the route unit tests pin those events. Keep this output readable.
  vi.spyOn(rootLogger, "warn").mockImplementation(() => undefined);
  vi.spyOn(rootLogger, "info").mockImplementation(() => undefined);
});

afterEach(async () => {
  // Rows created through the API or for a mutation test live for one test only.
  const eventRows = await db
    .select({ id: calendarEvents.id })
    .from(calendarEvents)
    .where(inArray(calendarEvents.createdBy, USER_IDS));
  const mutableEventIds = eventRows
    .map((row) => row.id)
    .filter((id) => !EVENT_IDS.includes(id));
  if (mutableEventIds.length > 0) {
    await db.delete(calendarEvents).where(inArray(calendarEvents.id, mutableEventIds));
  }

  const rows = await db
    .select({ id: projects.id })
    .from(projects)
    .where(inArray(projects.createdBy, USER_IDS));
  const ids = rows.map((row) => row.id).filter((id) => ![...seeded.values()].some((p) => p.id === id));
  if (ids.length > 0) await db.delete(projects).where(inArray(projects.id, ids));
});

afterAll(async () => {
  await db.delete(calendarEvents).where(inArray(calendarEvents.id, EVENT_IDS));
  await db.delete(calendarEvents).where(inArray(calendarEvents.createdBy, USER_IDS));
  await db.delete(projects).where(inArray(projects.createdBy, USER_IDS));
  // Member rows cascade from the profile; roles cascade from the user.
  await db.delete(creatorProfiles).where(inArray(creatorProfiles.id, [CREATOR_A_ID, CREATOR_B_ID]));
  await db.delete(users).where(inArray(users.id, USER_IDS));
});

// ── Tests ──

describe("project routes (real DB)", () => {
  it("answers 401 without a session, on the collection and on a row route", async () => {
    signInAs(null);

    expect((await listProjects()).status).toBe(401);
    expect((await app.request(`/api/projects/${fixture("creatorA").id}`)).status).toBe(401);
  });

  describe("unfiltered project list", () => {
    it.each([
      CALLERS.ownerA,
      CALLERS.editorA,
      CALLERS.ownerB,
      CALLERS.stakeholderOwnerA,
      CALLERS.stakeholder,
      CALLERS.admin,
      CALLERS.adminStakeholder,
    ])("holds exactly the projects $label may reach", async (caller) => {
      signInAs(caller.userId);

      await expectListScope(caller);
    });

    it.each([CALLERS.viewerA, CALLERS.outsider])(
      "refuses $label with 403 instead of an empty list",
      async (caller) => {
        signInAs(caller.userId);

        const res = await listProjects();

        expect(res.status).toBe(403);
        expect(await res.json()).toStrictEqual({
          error: { code: "FORBIDDEN", message: "Insufficient permissions" },
        });
      },
    );

    it("applies the caller's scope in SQL before pagination", async () => {
      signInAs(OWNER_A_ID);

      // The governance and foreign-creator rows are older than anything this owner may
      // reach. A scope applied after the LIMIT would leave the first page without them and
      // so empty; in SQL it leaves this owner's two projects, one per page.
      const first = (await (await listProjects("?limit=1")).json()) as ProjectList;
      expect(first.items.map((item) => item.id)).toEqual([fixture("creatorA").id]);
      expect(first.nextCursor).not.toBeNull();

      const next = `?limit=1&cursor=${encodeURIComponent(first.nextCursor ?? "")}`;
      const second = (await (await listProjects(next)).json()) as ProjectList;
      expect(second.items.map((item) => item.id)).toEqual([fixture("creatorA2").id]);
      expect(second.nextCursor).toBeNull();
    });
  });

  describe("creator-filtered project list", () => {
    it.each([CALLERS.ownerA, CALLERS.editorA])(
      "shows $label only that creator's projects: no governance, no foreign creator",
      async (caller) => {
        signInAs(caller.userId);

        const res = await listProjects(`?creatorId=${CREATOR_A_ID}`);

        expect(res.status).toBe(200);
        const body = (await res.json()) as ProjectList;
        expect(body.items.map((item) => item.id)).toContain(fixture("creatorA").id);
        for (const item of body.items) expect(item.creatorId).toBe(CREATOR_A_ID);
      },
    );

    it("keeps governance projects in a stakeholder's creator-filtered list", async () => {
      signInAs(STAKEHOLDER_OWNER_A_ID);

      const res = await listProjects(`?creatorId=${CREATOR_A_ID}`);
      const body = (await res.json()) as ProjectList;

      expect(res.status).toBe(200);
      const listedIds = body.items.map((item) => item.id);
      expect(listedIds).toContain(fixture("creatorA").id);
      expect(listedIds).toContain(fixture("governance").id);
      expect(listedIds).not.toContain(fixture("creatorB").id);
    });

    it("lets an admin list any creator's projects without governance rows", async () => {
      signInAs(ADMIN_ID);

      const res = await listProjects(`?creatorId=${CREATOR_B_ID}`);
      const body = (await res.json()) as ProjectList;

      expect(res.status).toBe(200);
      expect(body.items.map((item) => item.id)).toContain(fixture("creatorB").id);
      for (const item of body.items) expect(item.creatorId).toBe(CREATOR_B_ID);
    });

    it.each([CALLERS.viewerA, CALLERS.outsider, CALLERS.stakeholder, CALLERS.ownerB])(
      "refuses $label a creator they cannot manage with 403",
      async (caller) => {
        signInAs(caller.userId);

        const res = await listProjects(`?creatorId=${CREATOR_A_ID}`);

        expect(res.status).toBe(403);
      },
    );
  });

  describe("project creation", () => {
    const uniqueName = (label: string): string => `${label} ${RUN_SUFFIX}`;

    it.each([CALLERS.ownerA, CALLERS.editorA])(
      "lets $label create a project for their creator",
      async (caller) => {
        signInAs(caller.userId);

        const res = await createProject({ name: uniqueName("Creator project"), creatorId: CREATOR_A_ID });

        expect(res.status).toBe(201);
        const { project } = (await res.json()) as {
          project: { id: string; creatorId: string | null; createdBy: string };
        };
        expect(project.creatorId).toBe(CREATOR_A_ID);
        expect(project.createdBy).toBe(caller.userId);
        const [row] = await db.select().from(projects).where(eq(projects.id, project.id));
        expect(row?.creatorId).toBe(CREATOR_A_ID);
      },
    );

    it("lets an admin create a project for any creator through the bypass", async () => {
      signInAs(ADMIN_ID);

      const res = await createProject({ name: uniqueName("Admin project"), creatorId: CREATOR_B_ID });

      expect(res.status).toBe(201);
      const { project } = (await res.json()) as { project: { creatorId: string | null } };
      expect(project.creatorId).toBe(CREATOR_B_ID);
    });

    it.each([CALLERS.viewerA, CALLERS.outsider, CALLERS.stakeholder, CALLERS.ownerB])(
      "refuses $label a creator project with 403 and writes nothing",
      async (caller) => {
        signInAs(caller.userId);
        const name = uniqueName("Refused creator project");

        const res = await createProject({ name, creatorId: CREATOR_A_ID });

        expect(res.status).toBe(403);
        expect(await storedProjectIdsNamed(name)).toHaveLength(0);
      },
    );

    it.each([CALLERS.stakeholder, CALLERS.stakeholderOwnerA, CALLERS.adminStakeholder])(
      "lets $label create a governance project",
      async (caller) => {
        signInAs(caller.userId);

        const res = await createProject({ name: uniqueName("Governance project") });

        expect(res.status).toBe(201);
        const { project } = (await res.json()) as { project: { creatorId: string | null } };
        expect(project.creatorId).toBeNull();
      },
    );

    it.each([
      CALLERS.ownerA,
      CALLERS.editorA,
      CALLERS.viewerA,
      CALLERS.outsider,
      CALLERS.ownerB,
      CALLERS.admin,
    ])("refuses $label a governance project with 403 and writes nothing", async (caller) => {
      signInAs(caller.userId);
      const name = uniqueName("Refused governance project");

      const res = await createProject({ name });

      expect(res.status).toBe(403);
      expect(await storedProjectIdsNamed(name)).toHaveLength(0);
    });
  });

  describe("row-addressed routes", () => {
    it.each(REFUSED_ACCESS)(
      "answer the $key project like a missing one for $callerLabel, by UUID and by slug",
      async ({ userId, key }) => {
        signInAs(userId);
        const project = fixture(key);

        const before = await snapshotProjects([project.id]);
        const timelineBefore = await timelineOf(project.id);

        for (const route of ROW_ROUTES) {
          const missing = await answer(route, randomUUID());
          expect(missing.status).toBe(404);
          // Row routes accept both UUIDs and slugs; an unauthorized existing slug must
          // answer with the exact same 404 as an unknown slug or missing UUID.
          const unknownSlug = await answer(route, `no-such-project-${randomUUID()}`);
          expect(unknownSlug).toStrictEqual(missing);

          const byUuid = await answer(route, project.id);
          expect(byUuid, `${route.name} by UUID`).toStrictEqual(missing);
          const bySlug = await answer(route, project.slug);
          expect(bySlug, `${route.name} by slug`).toStrictEqual(unknownSlug);

          const disclosed = JSON.stringify([byUuid.body, bySlug.body]);
          expect(disclosed).not.toContain(project.slug);
          expect(disclosed).not.toContain(project.name);
        }

        // Refusal comes before any mutation: the row is as it was and still owns its events.
        expect(await snapshotProjects([project.id])).toStrictEqual(before);
        expect(await timelineOf(project.id)).toStrictEqual(timelineBefore);
      },
    );

    it.each(ALLOWED_ACCESS)(
      "serve the $key project and its timeline to $callerLabel by UUID and by slug",
      async ({ userId, key }) => {
        signInAs(userId);
        const project = fixture(key);

        for (const identifier of [project.id, project.slug]) {
          const detail = await app.request(`/api/projects/${identifier}`);
          expect(detail.status).toBe(200);
          const body = (await detail.json()) as { project: { id: string } };
          expect(body.project.id).toBe(project.id);

          const timeline = await app.request(`/api/projects/${identifier}/events`);
          expect(timeline.status).toBe(200);
        }
      },
    );
  });

  describe("authorized use", () => {
    const mutableProject = (creatorId: string | null): Promise<string> =>
      insertMutableProject(creatorId);

    it.each([CALLERS.ownerA, CALLERS.editorA])(
      "lets $label rename, complete and delete their creator's project",
      async (caller) => {
        signInAs(caller.userId);
        const projectId = await mutableProject(CREATOR_A_ID);
        const eventId = await seedEvent(projectId, CREATOR_A_ID, {
          title: "Event of a project about to be deleted",
          startAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          eventType: "recording-session",
        });

        const renamed = await app.request(
          `/api/projects/${projectId}`,
          withJson("PATCH", { name: `Renamed ${RUN_SUFFIX}` }),
        );
        expect(renamed.status).toBe(200);

        const completed = await app.request(
          `/api/projects/${projectId}`,
          withJson("PATCH", { completed: true }),
        );
        expect(completed.status).toBe(200);
        const [row] = await db.select().from(projects).where(eq(projects.id, projectId));
        expect(row?.name).toBe(`Renamed ${RUN_SUFFIX}`);
        expect(row?.completed).toBe(true);

        const deleted = await app.request(`/api/projects/${projectId}`, { method: "DELETE" });
        expect(deleted.status).toBe(204);
        expect(await db.select().from(projects).where(eq(projects.id, projectId))).toHaveLength(0);
        // A real delete detaches the timeline, the side effect a refused delete never has.
        const [orphan] = await db
          .select({ projectId: calendarEvents.projectId })
          .from(calendarEvents)
          .where(eq(calendarEvents.id, eventId));
        expect(orphan?.projectId).toBeNull();
      },
    );

    it("lets a stakeholder rename and delete a governance project", async () => {
      signInAs(STAKEHOLDER_ID);
      const projectId = await mutableProject(null);

      const renamed = await app.request(
        `/api/projects/${projectId}`,
        withJson("PATCH", { name: `Governance rename ${RUN_SUFFIX}` }),
      );
      expect(renamed.status).toBe(200);

      const deleted = await app.request(`/api/projects/${projectId}`, { method: "DELETE" });
      expect(deleted.status).toBe(204);
      expect(await db.select().from(projects).where(eq(projects.id, projectId))).toHaveLength(0);
    });

    it("lets an admin who is not a stakeholder manage any creator's project", async () => {
      signInAs(ADMIN_ID);
      const projectId = await mutableProject(CREATOR_B_ID);

      const renamed = await app.request(
        `/api/projects/${projectId}`,
        withJson("PATCH", { name: `Admin rename ${RUN_SUFFIX}` }),
      );
      expect(renamed.status).toBe(200);

      const deleted = await app.request(`/api/projects/${projectId}`, { method: "DELETE" });
      expect(deleted.status).toBe(204);
      expect(await db.select().from(projects).where(eq(projects.id, projectId))).toHaveLength(0);
    });

    it("lists the upcoming events and open tasks of a creator project for its owner", async () => {
      signInAs(OWNER_A_ID);

      const res = await app.request(`/api/projects/${fixture("creatorA").id}/events`);
      const body = (await res.json()) as { items: Array<{ id: string }> };

      expect(res.status).toBe(200);
      expect(body.items.map((item) => item.id)).toEqual(
        expect.arrayContaining([openTaskId, futureEventId]),
      );
      expect(body.items.map((item) => item.id)).not.toContain(pastEventId);
    });

    it.each([CALLERS.ownerA, CALLERS.editorA])(
      "lets $label create and complete a creator project task via the creator-scoped route while org calendar complete rejects them with 403",
      async (caller) => {
        signInAs(caller.userId);
        const projectId = await mutableProject(CREATOR_A_ID);

        const created = await app.request(
          `/api/creators/${CREATOR_A_ID}/events`,
          withJson("POST", {
            title: `Creator task ${RUN_SUFFIX}`,
            startAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
            eventType: "task",
            projectId,
          }),
        );
        expect(created.status).toBe(201);
        const { event } = (await created.json()) as {
          event: { id: string; completedAt: string | null };
        };
        expect(event.completedAt).toBeNull();

        // Org-scoped completion requires the stakeholder role, which this creator member lacks.
        const orgToggle = await app.request(
          `/api/calendar/events/${event.id}/complete`,
          { method: "PATCH" },
        );
        expect(orgToggle.status).toBe(403);

        // Creator-scoped completion authorizes via manageScheduling and persists completion.
        const creatorComplete = await app.request(
          `/api/creators/${CREATOR_A_ID}/events/${event.id}/complete`,
          { method: "PATCH" },
        );
        expect(creatorComplete.status).toBe(200);
        const completedBody = (await creatorComplete.json()) as {
          event: { id: string; completedAt: string | null };
        };
        expect(completedBody.event.completedAt).not.toBeNull();

        // Toggling again returns completedAt to null.
        const creatorReopen = await app.request(
          `/api/creators/${CREATOR_A_ID}/events/${event.id}/complete`,
          { method: "PATCH" },
        );
        expect(creatorReopen.status).toBe(200);
        const reopenedBody = (await creatorReopen.json()) as {
          event: { id: string; completedAt: string | null };
        };
        expect(reopenedBody.event.completedAt).toBeNull();
      },
    );

    it.each([CALLERS.viewerA, CALLERS.outsider, CALLERS.ownerB, CALLERS.stakeholder])(
      "refuses $label creator-scoped task completion with 403 without mutating the task",
      async (caller) => {
        signInAs(caller.userId);

        const res = await app.request(
          `/api/creators/${CREATOR_A_ID}/events/${openTaskId}/complete`,
          { method: "PATCH" },
        );
        expect(res.status).toBe(403);

        const [row] = await db
          .select({ completedAt: calendarEvents.completedAt })
          .from(calendarEvents)
          .where(eq(calendarEvents.id, openTaskId));
        expect(row?.completedAt).toBeNull();
      },
    );
  });
});
