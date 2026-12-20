import { createFileRoute } from "@tanstack/react-router";
import type React from "react";

import type {
  CreateSimulcastDestination,
  SimulcastDestination,
  UpdateSimulcastDestination,
} from "@snc/shared";

import { RouteErrorBoundary } from "../../components/error/route-error-boundary.js";
import { SimulcastDestinationManager } from "../../components/simulcast/simulcast-destination-manager.js";
import { apiGet, apiMutate } from "../../lib/fetch-utils.js";
import pageHeadingStyles from "../../styles/page-heading.module.css";
import styles from "./simulcast.module.css";

// ── Route ──

export const Route = createFileRoute("/admin/simulcast")({
  head: () => ({ meta: [{ title: "Simulcast — S/NC" }] }),
  errorComponent: RouteErrorBoundary,
  component: SimulcastPage,
});

// ── API Callbacks ──

const fetchDestinations = async () =>
  apiGet<{ destinations: SimulcastDestination[] }>("/api/simulcast");

const createDestination = async (input: CreateSimulcastDestination) =>
  apiMutate("/api/simulcast", { method: "POST", body: input });

const updateDestination = async (id: string, input: UpdateSimulcastDestination) =>
  apiMutate(`/api/simulcast/${id}`, { method: "PATCH", body: input });

const deleteDestination = async (id: string) =>
  apiMutate(`/api/simulcast/${id}`, { method: "DELETE" });

// ── Component ──

function SimulcastPage(): React.ReactElement {
  return (
    <div className={styles.page}>
      <div className={styles.pageHeader}>
        <h1 className={pageHeadingStyles.heading}>Simulcast</h1>
        <p className={styles.subtitle}>
          Manage external RTMP destinations for S/NC TV simulcasting.
        </p>
      </div>

      <SimulcastDestinationManager
        fetchDestinations={fetchDestinations}
        createDestination={createDestination}
        updateDestination={updateDestination}
        deleteDestination={deleteDestination}
        variant="table"
        // Platform destinations forward the broadcast: every change restarts its forward.
        changesTakeEffect="immediately"
      />
    </div>
  );
}
