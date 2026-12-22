import { useEffect, useState } from "react";
import { loadCities } from "../lib/places.ts";

/** Loads the world list of cities once `wanted`, and draws the component again when it has arrived. */
export function useCities(wanted: boolean) {
  const [, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    if (wanted) void loadCities().then(() => live && setReady(true));
    return () => {
      live = false;
    };
  }, [wanted]);
}
