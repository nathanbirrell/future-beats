import { format, parseISO } from "date-fns";

/** Path to a file in public/, which may be served from under a sub-path */
export const asset = (path: string) =>
  `${import.meta.env.BASE_URL}${path.replace(/^\//, "")}`;

export const formatDate = (date: string) =>
  format(parseISO(date), "MMMM d yyyy");

export const formatClock = (time: number) =>
  new Date(time).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });

/** Milliseconds to duration string format "4:20:13" */
export const millisecondsToDuration = (milliseconds: number) => {
  const total = Math.max(0, Math.floor(milliseconds / 1000));
  const pad = (n: number) => String(n).padStart(2, "0");
  const hours = Math.floor(total / 3600);
  const minutes = pad(Math.floor(total / 60) % 60);
  return `${hours ? `${hours}:` : ""}${minutes}:${pad(total % 60)}`;
};

/** "04:20:13" or "20:13" to milliseconds */
export const durationStringToMilliseconds = (value: string | null) => {
  if (!value || !/^(\d+:)?\d+:\d+$/.test(value)) return undefined;
  return value.split(":").reduce((sum, part) => sum * 60 + Number(part), 0) * 1000;
};
