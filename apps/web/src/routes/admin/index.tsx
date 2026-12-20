import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import type React from "react";
import { clsx } from "clsx/lite";
import { Users } from "lucide-react";

import type { AdminUser, Role } from "@snc/shared";

import { RouteErrorBoundary } from "../../components/error/route-error-boundary.js";
import { assignRole, revokeRole } from "../../lib/admin.js";
import { useCursorPagination } from "../../hooks/use-cursor-pagination.js";
import { UserRoleManager } from "../../components/admin/user-role-manager.js";
import errorStyles from "../../styles/error-alert.module.css";
import formStyles from "../../styles/form.module.css";
import listingStyles from "../../styles/listing-page.module.css";
import pageHeadingStyles from "../../styles/page-heading.module.css";
import styles from "../admin.module.css";

export const Route = createFileRoute("/admin/")({
  errorComponent: RouteErrorBoundary,
  head: () => ({ meta: [{ title: "Admin — S/NC" }] }),
  component: AdminPage,
});

const SEARCH_DEBOUNCE_MS = 200;

function AdminPage(): React.ReactElement {
  const [searchInput, setSearchInput] = useState("");
  const [activeQuery, setActiveQuery] = useState("");

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === activeQuery) return;
    const timer = setTimeout(() => {
      setActiveQuery(trimmed);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchInput, activeQuery]);

  const {
    items: users,
    nextCursor,
    isLoading,
    error,
    loadMore,
  } = useCursorPagination<AdminUser>({
    buildUrl: (cursor) => {
      const params = new URLSearchParams();
      if (cursor) params.set("cursor", cursor);
      params.set("limit", "20");
      if (activeQuery) params.set("q", activeQuery);
      return `/api/admin/users?${params.toString()}`;
    },
    deps: [activeQuery],
    fetchOptions: { credentials: "include" },
  });

  const [actionError, setActionError] = useState<string | null>(null);
  const [localUsers, setLocalUsers] = useState<Map<string, AdminUser>>(new Map());

  const getUser = (u: AdminUser): AdminUser => localUsers.get(u.id) ?? u;

  const handleAssignRole = async (
    userId: string,
    role: Role,
  ): Promise<void> => {
    setActionError(null);
    try {
      const result = await assignRole(userId, { role });
      setLocalUsers((prev) => new Map(prev).set(userId, result.user));
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Failed to assign role");
    }
  };

  const handleRevokeRole = async (
    userId: string,
    role: Role,
  ): Promise<void> => {
    setActionError(null);
    try {
      const result = await revokeRole(userId, { role });
      setLocalUsers((prev) => new Map(prev).set(userId, result.user));
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Failed to revoke role");
    }
  };

  const handleSearchSubmit = (e: React.FormEvent): void => {
    e.preventDefault();
    setActiveQuery(searchInput.trim());
  };

  const handleClearSearch = (): void => {
    setSearchInput("");
    setActiveQuery("");
  };

  return (
    <div className={styles.page}>
      <h1 className={pageHeadingStyles.heading}>Admin</h1>

      <form
        className={styles.searchForm}
        role="search"
        onSubmit={handleSearchSubmit}
      >
        <label htmlFor="admin-user-search" className={formStyles.label}>
          Search users
        </label>
        <div className={styles.searchRow}>
          <input
            id="admin-user-search"
            type="search"
            maxLength={254}
            className={clsx(formStyles.input, styles.searchInput)}
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by name or email"
          />
          {searchInput.length > 0 && (
            <button
              type="button"
              className={styles.clearButton}
              onClick={handleClearSearch}
              aria-label="Clear search"
            >
              Clear
            </button>
          )}
        </div>
      </form>

      {actionError !== null && (
        <div className={errorStyles.error} role="alert">{actionError}</div>
      )}

      {isLoading && users.length === 0 ? (
        <p className={listingStyles.status}>Loading users...</p>
      ) : error !== null && users.length === 0 ? (
        <div className={errorStyles.error} role="alert">{error}</div>
      ) : (
        <>
          <div className={styles.userList}>
            {users.map((user) => (
              <UserRoleManager
                key={user.id}
                user={getUser(user)}
                onAssignRole={handleAssignRole}
                onRevokeRole={handleRevokeRole}
              />
            ))}
          </div>

          {users.length === 0 && !isLoading && (
            <div className={listingStyles.empty}>
              <Users size={32} aria-hidden="true" />
              <p>
                {activeQuery
                  ? `No users matching \u201C${activeQuery}\u201D`
                  : "No users found"}
              </p>
            </div>
          )}

          {nextCursor !== null && (
            <div className={listingStyles.loadMoreWrapper}>
              <button
                type="button"
                className={listingStyles.loadMoreButton}
                onClick={loadMore}
                disabled={isLoading}
              >
                {isLoading ? "Loading..." : "Load more"}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
