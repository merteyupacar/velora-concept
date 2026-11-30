"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** İstemcide hydrate olduktan sonra true döner (localStorage'a bağlı arayüzler için). */
export function useHydrated() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
