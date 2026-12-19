"use client";

import { useEffect, useState } from "react";
import { asset } from "@/helper";
import { getSchedule, type CatalogueShow, type Slot } from "./schedule";

type Station = {
  slots: Slot[];
  /** Station time: the local clock corrected against the web server's */
  now: () => number;
  time: number;
  error: boolean;
};

export const useStation = (upcoming = 3): Station => {
  const [shows, setShows] = useState<CatalogueShow[]>([]);
  const [offset, setOffset] = useState(0);
  const [time, setTime] = useState(0);
  const [error, setError] = useState(false);

  useEffect(() => {
    const load = async () => {
      const sentAt = Date.now();
      const response = await fetch(asset("/catalogue.json"), {
        cache: "no-cache",
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      // A wrong device clock would put this listener out of step with the rest.
      // The Date header only has whole seconds, so ignore small differences.
      const serverDate = Date.parse(response.headers.get("date") || "");
      const drift = serverDate + 500 - (sentAt + Date.now()) / 2;
      if (Math.abs(drift) > 2000) setOffset(drift);

      setShows(await response.json());
    };
    load().catch((e) => {
      console.error(e);
      setError(true);
    });
  }, []);

  useEffect(() => {
    const tick = () => setTime(Date.now() + offset);
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [offset]);

  return {
    slots: time ? getSchedule(shows, time, upcoming) : [],
    now: () => Date.now() + offset,
    time,
    error,
  };
};
