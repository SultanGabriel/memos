import { Code, ConnectError } from "@connectrpc/connect";
import { useCallback, useEffect, useRef, useState } from "react";
import { type DataSheetDocumentV1, writeDataSheetDocument } from "@/components/data-sheet/data-sheet-model";
import type { State } from "@/types/proto/api/common_pb";
import { useUpdateDataSheet } from "./useDataSheetQueries";

const SAVE_DELAY_MS = 1500;

interface Snapshot {
  title: string;
  description: string;
  state: State;
  document: DataSheetDocumentV1;
}

type SaveStatus = "Saved" | "Saving…" | "Unsaved changes" | "Save failed" | "Save conflict";

export function useDataSheetSave(name: string, initialRevision: bigint, initial: Snapshot) {
  const { mutateAsync } = useUpdateDataSheet();
  const [values, setValues] = useState(initial);
  const [status, setStatus] = useState<SaveStatus>("Saved");
  const [error, setError] = useState("");
  const latest = useRef(initial);
  const saved = useRef(initial);
  const revision = useRef(initialRevision);
  const inFlight = useRef<Promise<boolean> | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const conflict = useRef(false);
  const mounted = useRef(false);

  const hasPending = useCallback(() => latest.current !== saved.current, []);

  const flush = useCallback((): Promise<boolean> => {
    window.clearTimeout(timer.current);
    if (conflict.current) return Promise.resolve(false);
    if (inFlight.current) return inFlight.current;

    async function savePending() {
      while (hasPending()) {
        const snapshot = latest.current;
        const previous = saved.current;
        const fields = (Object.keys(snapshot) as (keyof Snapshot)[]).filter((key) => snapshot[key] !== previous[key]);
        if (fields.length === 0) {
          saved.current = snapshot;
          break;
        }
        if (mounted.current) {
          setStatus("Saving…");
          setError("");
        }
        try {
          const updated = await mutateAsync({
            dataSheet: {
              name,
              title: snapshot.title,
              description: snapshot.description,
              state: snapshot.state,
              document: fields.includes("document") ? writeDataSheetDocument(snapshot.document) : undefined,
            },
            updateMask: { paths: fields },
            expectedRevision: revision.current,
          });
          revision.current = updated.revision;
          saved.current = snapshot;
        } catch (reason) {
          const saveError = ConnectError.from(reason);
          conflict.current = saveError.code === Code.FailedPrecondition;
          window.clearTimeout(timer.current);
          if (mounted.current) {
            setStatus(conflict.current ? "Save conflict" : "Save failed");
            setError(conflict.current ? "This table was changed elsewhere. Reload to continue editing." : saveError.rawMessage);
          }
          return false;
        }
      }
      window.clearTimeout(timer.current);
      if (mounted.current) {
        setStatus("Saved");
        setError("");
      }
      return true;
    }

    inFlight.current = savePending().finally(() => {
      inFlight.current = null;
    });
    return inFlight.current;
  }, [hasPending, mutateAsync, name]);

  const change = useCallback(
    (patch: Partial<Snapshot>) => {
      latest.current = { ...latest.current, ...patch };
      setValues(latest.current);
      if (conflict.current || inFlight.current) return;
      setStatus("Unsaved changes");
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void flush(), SAVE_DELAY_MS);
    },
    [flush],
  );

  const discard = useCallback(() => {
    window.clearTimeout(timer.current);
    saved.current = latest.current;
  }, []);

  useEffect(() => {
    mounted.current = true;
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden" && hasPending()) void flush();
    };
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!hasPending()) return;
      void flush();
      event.preventDefault();
      event.returnValue = "";
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      mounted.current = false;
      window.clearTimeout(timer.current);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [flush, hasPending]);

  return { values, status, error, change, hasPending, flush, discard };
}
