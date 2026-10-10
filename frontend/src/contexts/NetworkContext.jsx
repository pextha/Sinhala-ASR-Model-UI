import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { Network } from '@capacitor/network';
import { recordsApi, statsApi } from '../api';

const NetworkContext = createContext();

const OFFLINE_RECORDS_KEY = 'katahanda_offline_records';
const CACHED_STATS_KEY = 'katahanda_cached_stats';
const CACHED_RECORDS_KEY = 'katahanda_cached_records';

export const NetworkProvider = ({ children }) => {
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [connectionType, setConnectionType] = useState('unknown');
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState(null);
  const [pendingRecords, setPendingRecords] = useState(() => {
    try {
      const saved = localStorage.getItem(OFFLINE_RECORDS_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const syncInProgressRef = useRef(false);

  // Helper to persist pending records to localStorage
  const persistPending = (records) => {
    setPendingRecords(records);
    try {
      localStorage.setItem(OFFLINE_RECORDS_KEY, JSON.stringify(records));
    } catch (e) {
      console.error('Failed to save offline records to localStorage:', e);
    }
  };

  // Save a new record when offline
  const saveOfflineRecord = useCallback((recordData) => {
    const newRecord = {
      ...recordData,
      id: `local_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
      created_at: new Date().toISOString(),
      status: 'pending',
      is_offline: true,
    };

    const updated = [newRecord, ...pendingRecords];
    persistPending(updated);

    // Also update cached records so home/review pages show it immediately
    try {
      const cached = localStorage.getItem(CACHED_RECORDS_KEY);
      const parsed = cached ? JSON.parse(cached) : [];
      localStorage.setItem(CACHED_RECORDS_KEY, JSON.stringify([newRecord, ...parsed]));
    } catch (e) {
      console.error('Failed to update cached records:', e);
    }

    return newRecord;
  }, [pendingRecords]);

  // Sync all pending records with cloud backend
  const syncPendingRecords = useCallback(async () => {
    if (syncInProgressRef.current) return;
    
    // Get fresh list from localStorage
    let currentPending = [];
    try {
      const saved = localStorage.getItem(OFFLINE_RECORDS_KEY);
      currentPending = saved ? JSON.parse(saved) : [];
    } catch {
      currentPending = [];
    }

    if (currentPending.length === 0) return;

    syncInProgressRef.current = true;
    setIsSyncing(true);

    const remainingPending = [];
    let syncedCount = 0;

    for (const record of currentPending) {
      try {
        const payload = {
          name: record.name,
          region: record.region,
          occupation: record.occupation,
          raw_transcript: record.raw_transcript,
          status: 'synced',
          source: record.source || 'voice_form',
          form_data_json: record.form_data_json,
        };

        await recordsApi.create(payload);
        syncedCount++;
      } catch (err) {
        console.warn(`Sync failed for record ${record.id}:`, err);
        // Keep in queue for next sync attempt
        remainingPending.push(record);
      }
    }

    persistPending(remainingPending);
    setLastSyncTime(new Date());
    setIsSyncing(false);
    syncInProgressRef.current = false;

    // Dispatch custom event so Home & Review pages can auto-refresh
    if (syncedCount > 0) {
      window.dispatchEvent(new CustomEvent('katahanda:records-synced', { detail: { count: syncedCount } }));
    }
  }, []);

  // Update status handler
  const handleNetworkChange = useCallback((status) => {
    const connected = Boolean(status?.connected);
    const connType = status?.connectionType || 'unknown';

    setIsOnline(connected);
    setConnectionType(connType);

    if (connected) {
      // Trigger background sync when transitioning to online
      setTimeout(() => {
        syncPendingRecords();
      }, 800);
    }
  }, [syncPendingRecords]);

  // Initial and reactive network detection
  useEffect(() => {
    let networkListener = null;

    const initNetwork = async () => {
      try {
        // Query Capacitor Network plugin (native Android ConnectivityManager)
        const status = await Network.getStatus();
        handleNetworkChange(status);

        // Listen for realtime changes from Android OS
        networkListener = await Network.addListener('networkStatusChange', (status) => {
          handleNetworkChange(status);
        });
      } catch (e) {
        console.warn('Capacitor Network plugin not available, using DOM fallback:', e);
      }
    };

    initNetwork();

    // DOM fallbacks for browser/PWA compatibility
    const onOnline = () => {
      setIsOnline(true);
      Network.getStatus().then(handleNetworkChange).catch(() => {
        setIsOnline(true);
        syncPendingRecords();
      });
    };

    const onOffline = () => {
      setIsOnline(false);
      setConnectionType('none');
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    // Periodic heartbeat (every 12 seconds) to guarantee accuracy on cellular mobile networks
    const interval = setInterval(async () => {
      try {
        const status = await Network.getStatus();
        setIsOnline(status.connected);
        setConnectionType(status.connectionType);
      } catch {
        setIsOnline(navigator.onLine);
      }
    }, 12000);

    return () => {
      if (networkListener && typeof networkListener.remove === 'function') {
        networkListener.remove();
      }
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      clearInterval(interval);
    };
  }, [handleNetworkChange, syncPendingRecords]);

  const value = {
    isOnline,
    connectionType,
    isSyncing,
    lastSyncTime,
    pendingRecords,
    pendingCount: pendingRecords.length,
    saveOfflineRecord,
    syncPendingRecords,
  };

  return (
    <NetworkContext.Provider value={value}>
      {children}
    </NetworkContext.Provider>
  );
};

export const useNetwork = () => {
  const context = useContext(NetworkContext);
  if (!context) {
    throw new Error('useNetwork must be used within a NetworkProvider');
  }
  return context;
};
