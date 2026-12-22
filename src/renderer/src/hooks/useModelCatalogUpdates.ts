import { useEffect, useState } from 'react';
import { MODEL_CATALOG_EVENT, refreshModelCatalog } from '@/store/config';

/** Refresh the live provider list when a picker opens or the owner asks. */
export function useModelCatalogUpdates(): () => void {
  const [, changed] = useState(0);
  useEffect(() => {
    const update = () => changed((v) => v + 1);
    window.addEventListener(MODEL_CATALOG_EVENT, update);
    void refreshModelCatalog();
    return () => window.removeEventListener(MODEL_CATALOG_EVENT, update);
  }, []);
  return () => { void refreshModelCatalog(true); };
}
