import {
  CUSTOM_CATEGORY_KEY,
  buildServiceCategorySnapshot,
  deriveCategoryRootKey,
  resolveCanonicalCategoryFields,
} from "../services/categories/catalog";

describe("service category catalog helpers", () => {
  it("builds hierarchical roots and leaves from service_categories rows", () => {
    const snapshot = buildServiceCategorySnapshot([
      {
        key: "engine",
        level: 0,
        label_da: "Motor",
        label_en: "Engine",
        icon: "speedometer-outline",
        sort_order: 100,
      },
      {
        key: "engine.impeller",
        parent_key: "engine",
        level: 1,
        label_da: "Impeller",
        label_en: "Impeller",
        icon: "speedometer-outline",
        sort_order: 120,
      },
      {
        key: CUSTOM_CATEGORY_KEY,
        parent_key: "misc",
        level: 1,
        label_da: "Andet - beskriv selv",
        label_en: "Other - describe it",
        icon: "add-circle-outline",
        sort_order: 1030,
        allow_free_text: true,
      },
    ]);

    expect(snapshot.roots.map((root) => root.key)).toEqual(expect.arrayContaining(["engine", "misc"]));
    expect(snapshot.leaves.map((leaf) => leaf.key)).toEqual(
      expect.arrayContaining(["engine.impeller", CUSTOM_CATEGORY_KEY])
    );
    expect(snapshot.leavesByRoot.engine[0].key).toBe("engine.impeller");
    expect(snapshot.byKey[CUSTOM_CATEGORY_KEY].allow_free_text).toBe(true);
  });

  it("keeps fallback misc.custom available when rows are missing", () => {
    const snapshot = buildServiceCategorySnapshot([]);

    expect(snapshot.hasFallbackOnly).toBe(true);
    expect(snapshot.leaves[0].key).toBe(CUSTOM_CATEGORY_KEY);
    expect(snapshot.leaves[0].allowFreeText).toBe(true);
  });

  it("derives canonical category fields without promoting legacy flat service_type values", () => {
    expect(
      resolveCanonicalCategoryFields({
        categoryKey: null,
        serviceType: "engine.impeller",
        categoryRoot: null,
      })
    ).toEqual({
      categoryKey: "engine.impeller",
      categoryRoot: "engine",
      serviceType: "engine.impeller",
    });

    expect(
      resolveCanonicalCategoryFields({
        categoryKey: null,
        serviceType: "engine_service",
        categoryRoot: null,
      })
    ).toEqual({
      categoryKey: null,
      categoryRoot: null,
      serviceType: "engine_service",
    });
  });

  it("accepts snake_case fields from Supabase-shaped rows", () => {
    expect(
      resolveCanonicalCategoryFields({
        category_key: "misc.custom",
        service_type: "misc.custom",
        category_root: "misc",
      })
    ).toEqual({
      categoryKey: "misc.custom",
      categoryRoot: "misc",
      serviceType: "misc.custom",
    });
  });

  it("derives root keys from canonical leaf keys", () => {
    expect(deriveCategoryRootKey("engine.impeller")).toBe("engine");
    expect(deriveCategoryRootKey("misc")).toBe("misc");
    expect(deriveCategoryRootKey(null)).toBeNull();
  });
});
