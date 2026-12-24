import { forgetMaps } from "@/components/strategy-map/map-store";
import { queryClient } from "./queryClient";

/**
 * Call after an admin starts or stops viewing as a firm. Everything already
 * loaded belongs to the firm they just left (its clients, contacts, boards),
 * and queries here never go stale on their own, so drop all of it.
 */
export function forgetFirmData() {
  forgetMaps();
  const keep = (key: unknown) => key === "/api/auth/user" || key === "/api/user/role";
  void queryClient.resetQueries({ predicate: (q) => !keep(q.queryKey[0]) });
  return queryClient.invalidateQueries({ queryKey: ["/api/user/role"] });
}
