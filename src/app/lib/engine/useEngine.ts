import { useCallback, useEffect, useRef, useState } from "react";
import { EngineClient } from "./engine-client";

/**
 * Mesin catur untuk satu berkas worker. Worker dibuat saat pertama dipakai dan dihentikan otomatis
 * saat komponen dilepas atau berkas mesin berganti. `info` = teks "pv ..." terakhir dari mesin.
 */
export function useEngine(file: string | null) {
  const clientRef = useRef<EngineClient | null>(null);
  const fileRef = useRef(file);
  const [info, setInfo] = useState("");

  useEffect(() => {
    fileRef.current = file;
    return () => {
      if (clientRef.current) clientRef.current.terminate();
      clientRef.current = null;
    };
  }, [file]);

  const get = useCallback((): EngineClient => {
    if (!fileRef.current) throw new Error("Berkas mesin belum dipilih.");
    if (!clientRef.current) {
      clientRef.current = new EngineClient(fileRef.current);
      clientRef.current.onInfo(setInfo);
    }
    return clientRef.current;
  }, []);

  /** Hentikan worker sekarang (mis. permainan baru); worker baru dibuat otomatis pada pemakaian berikutnya. */
  const reset = useCallback(() => {
    if (clientRef.current) clientRef.current.terminate();
    clientRef.current = null;
    setInfo("");
  }, []);

  return { get, reset, info };
}
