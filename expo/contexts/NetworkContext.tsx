import createContextHook from '@nkzw/create-context-hook';
import { useState, useEffect } from 'react';
import NetInfo from '@react-native-community/netinfo';

export const [NetworkProvider, useNetwork] = createContextHook(() => {
  const [isOnline, setIsOnline] = useState(true);
  const [isInitialized, setIsInitialized] = useState(false);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener(state => {
      const online = state.isConnected === true && state.isInternetReachable !== false;
      console.log('Network status:', online ? 'online' : 'offline');
      setIsOnline(online);
      setIsInitialized(true);
    });

    return () => unsubscribe();
  }, []);

  return {
    isOnline,
    isInitialized,
  };
});
