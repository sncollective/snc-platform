import { createFileRoute, getRouteApi } from "@tanstack/react-router";
import type React from "react";
import { z } from "zod/mini";

import { PressEditor } from "./-press-editor.js";

const parentRoute = getRouteApi("/creators/$creatorId/manage");

export const Route = createFileRoute("/creators/$creatorId/manage/press")({
  validateSearch: z.object({
    attachKey: z.optional(z.string()),
    attachSlot: z.optional(z.enum(["banner", "about", "gallery"])),
  }),
  head: () => ({ meta: [{ title: "Manage Press Page — S/NC" }] }),
  component: ManagePressPage,
});

function ManagePressPage(): React.ReactElement {
  const { creator } = parentRoute.useLoaderData();
  const { creatorId: creatorSlug } = Route.useParams();
  const { attachKey, attachSlot } = Route.useSearch();
  return (
    <PressEditor
      creatorId={creator.id}
      creatorSlug={creatorSlug}
      {...(attachKey && attachSlot ? { initialAttach: { key: attachKey, slot: attachSlot } } : {})}
    />
  );
}
