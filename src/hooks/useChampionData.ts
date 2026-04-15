import { useEffect, useState } from 'react';
import { championDataService } from '../services/championData';

export function useChampionData(): boolean {
  const [isLoaded, setIsLoaded] = useState(championDataService.isLoaded());

  useEffect(() => {
    let isMounted = true;

    async function loadChampionData() {
      await championDataService.loadChampionData();
      if (isMounted) {
        setIsLoaded(true);
      }
    }

    loadChampionData();

    return () => {
      isMounted = false;
    };
  }, []);

  return isLoaded;
}
