import {
  normalizeRequestRowForUI,
  toServiceRequestInsert,
} from "../services/requests/normalize";

describe("service request normalization", () => {
  it("writes canonical category fields and payload mirrors on insert", () => {
    const row = toServiceRequestInsert("owner-1", "boat-1", {
      title: "Skift impeller",
      category_key: "engine.impeller",
      service_type: "engine.impeller",
      description: "Motoren bliver varm",
      deadlineType: "Fleksibel",
      payload: {
        custom: true,
      },
    });

    expect(row).toMatchObject({
      owner_id: "owner-1",
      boat_id: "boat-1",
      title: "Skift impeller",
      category_key: "engine.impeller",
      category_root: "engine",
      service_type: "engine.impeller",
      service_name: "Skift impeller",
    });
    expect(row.payload).toMatchObject({
      category_key: "engine.impeller",
      category_root: "engine",
      service_type: "engine.impeller",
      service_name: "Skift impeller",
      custom: true,
    });
  });

  it("normalizes UI rows around category_key and derives root from payload", () => {
    const row = normalizeRequestRowForUI({
      status: "open",
      payload: {
        category_key: "misc.custom",
        service_type: "misc.custom",
      },
    });

    expect(row.category_key).toBe("misc.custom");
    expect(row.category_root).toBe("misc");
    expect(row.categoryKey).toBe("misc.custom");
    expect(row.categoryRoot).toBe("misc");
    expect(row.service_type).toBe("misc.custom");
    expect(row.serviceType).toBe("misc.custom");
  });

  it("does not turn legacy flat service_type values into canonical category keys", () => {
    const row = normalizeRequestRowForUI({
      status: "open",
      service_type: "engine_service",
      payload: {},
    });

    expect(row.category_key).toBeNull();
    expect(row.category_root).toBeNull();
    expect(row.service_type).toBe("engine_service");
  });
});
