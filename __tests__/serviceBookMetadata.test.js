jest.mock("../services/categories", () => ({
  CUSTOM_CATEGORY_KEY: "misc.custom",
  deriveCategoryRootKey: (value) => {
    const key = String(value || "").trim();
    if (!key) return null;
    return key.split(".")[0] || null;
  },
  getCachedCategoryLabel: (key) => {
    const value = String(key || "").trim();
    if (!value) return null;
    const leaf = value.split(".").pop() || value;
    return leaf
      .split(/[_-]+/)
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ");
  },
  getCachedCategoryMeta: () => ({ key: "misc", label: "Diverse", icon: "construct-outline" }),
  getCachedLeafOptions: () => [],
  isCustomCategoryKey: (value) => String(value || "").trim() === "misc.custom",
  resolveCanonicalCategoryFields: (input = {}) => {
    const categoryKey = input.categoryKey ?? input.category_key ?? null;
    const serviceType = input.serviceType ?? input.service_type ?? null;
    const categoryRoot = input.categoryRoot ?? input.category_root ?? null;
    const normalizedCategoryKey = categoryKey ? String(categoryKey).trim() : null;
    const normalizedServiceType = serviceType ? String(serviceType).trim() : null;
    const canonicalKey =
      normalizedCategoryKey ||
      (normalizedServiceType && normalizedServiceType.includes(".") ? normalizedServiceType : null);
    return {
      categoryKey: canonicalKey,
      categoryRoot: canonicalKey ? canonicalKey.split(".")[0] : categoryRoot || null,
      serviceType: normalizedServiceType || canonicalKey,
    };
  },
}));

import {
  getServiceBookComponents,
  inferServiceBookComponents,
  normalizeServiceBookComponents,
} from "../services/servicebook/metadata";

describe("service book category metadata", () => {
  it("maps legacy component keys onto canonical category keys", () => {
    expect(
      normalizeServiceBookComponents([
        "engine",
        { key: "navigation", label: "Navigation" },
      ])
    ).toEqual([
      { key: "engine.service", label: "Service" },
      { key: "nav.plotter", label: "Navigation" },
    ]);
  });

  it("prefers canonical category_key when inferring service book components", () => {
    expect(
      inferServiceBookComponents({
        category_key: "engine.impeller",
        service_type: "engine_service",
        title: "Skift impeller",
      })
    ).toEqual([{ key: "engine.impeller", label: "Impeller" }]);
  });

  it("falls back to legacy milestone component data using canonical keys", () => {
    expect(
      getServiceBookComponents({
        milestones: {
          components: ["engine", "pump"],
        },
      })
    ).toEqual([
      { key: "engine.service", label: "Service" },
      { key: "plumbing.bilge", label: "Bilge" },
    ]);
  });
});
