import { useEffect, useState } from 'react';
import { getFile } from '../../db/files';

/** Object URL for a stored file; revoked when the id changes or the component goes away. */
export function useFileUrl(id?: string) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let alive = true, made: string | undefined;
    setUrl(undefined);
    if (id) void getFile(id).then((r) => { if (alive && r) { made = URL.createObjectURL(r.blob); setUrl(made); } });
    return () => { alive = false; if (made) URL.revokeObjectURL(made); };
  }, [id]);
  return url;
}
