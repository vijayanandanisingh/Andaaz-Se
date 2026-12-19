import type { SavedRecipeRecord } from "../types/andaaz";

const STORAGE_KEY = "andaaz_se_archive_v1";

export function loadArchive(): SavedRecipeRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedRecipeRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveArchive(records: SavedRecipeRecord[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota errors gracefully
  }
}
