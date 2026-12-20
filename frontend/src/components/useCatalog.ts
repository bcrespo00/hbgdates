import { useState } from "react";

export function useCatalog<F extends string, T>(initial: F) {
  const [filter, setFilter] = useState<F>(initial);
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState("");
  const [revision, refresh] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [action, setAction] = useState<T | null>(null);
  function select(value: string) {
    setFilter(value as F);
    setQuery("");
  }
  function done(text: string) {
    setAction(null);
    setMessage(text);
    refresh(n => n + 1);
  }
  const controls = { filter, select, query, search: setQuery, message, clear: () => setMessage(""),
    retry: () => refresh(n => n + 1), status };
  return { controls, action, setAction, done, revision, setStatus };
}

export const normalize = (text: string) =>
  text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
