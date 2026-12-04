import { beforeEach, describe, expect, it } from "vitest";
import { useWorkspaceStore } from "@/store/workspace.store";

describe("useWorkspaceStore", () => {
  beforeEach(() => {
    useWorkspaceStore.getState().reset();
  });

  it("starts with the sidebar expanded", () => {
    expect(useWorkspaceStore.getState().isSidebarCollapsed).toBe(false);
  });

  it("toggles the sidebar", () => {
    useWorkspaceStore.getState().toggleSidebar();
    expect(useWorkspaceStore.getState().isSidebarCollapsed).toBe(true);

    useWorkspaceStore.getState().toggleSidebar();
    expect(useWorkspaceStore.getState().isSidebarCollapsed).toBe(false);
  });

  it("reset restores the initial state", () => {
    useWorkspaceStore.getState().toggleSidebar();
    useWorkspaceStore.getState().reset();
    expect(useWorkspaceStore.getState().isSidebarCollapsed).toBe(false);
  });
});
