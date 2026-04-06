// services/providers/catalog.js
import { getServiceCategoryTree } from "../categories";

export async function getAvailableServices(options) {
  return getServiceCategoryTree(options);
}
