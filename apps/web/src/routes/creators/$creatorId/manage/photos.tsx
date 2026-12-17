import { createFileRoute, getRouteApi, useNavigate } from "@tanstack/react-router";
import type React from "react";
import { z } from "zod/mini";

import { CREATOR_ROLE_PERMISSIONS } from "@snc/shared";

import { PhotoTreatmentStudio } from "../../../../components/photo-treatment/photo-treatment-studio.js";

const parentRoute = getRouteApi("/creators/$creatorId/manage");

export const Route = createFileRoute("/creators/$creatorId/manage/photos")({
  validateSearch: z.object({
    assetId: z.optional(z.string()),
  }),
  head: () => ({ meta: [{ title: "Photo Studio — S/NC" }] }),
  component: ManagePhotosPage,
});

function ManagePhotosPage(): React.ReactElement {
  const { creator, memberRole, isAdmin } = parentRoute.useLoaderData();
  const { creatorId: creatorSlug } = Route.useParams();
  const { assetId } = Route.useSearch();
  const navigate = useNavigate();

  const canEdit = isAdmin || CREATOR_ROLE_PERMISSIONS[memberRole].editProfile;

  return (
    <PhotoTreatmentStudio
      canonicalCreatorId={creator.id}
      creatorName={creator.displayName}
      canEdit={canEdit}
      initialAssetId={assetId}
      onAttachToPress={(artifactKey, slot) => {
        void navigate({
          to: "/creators/$creatorId/manage/press",
          params: { creatorId: creatorSlug },
          search: { attachKey: artifactKey, attachSlot: slot },
        });
      }}
    />
  );
}
