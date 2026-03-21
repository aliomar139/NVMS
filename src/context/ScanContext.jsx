import React, { createContext, useContext, useState, useEffect, useRef } from 'react';

const ScanContext = createContext();

export const useScan = () => useContext(ScanContext);

export const ScanProvider = ({ children }) => {
  const [activeScans, setActiveScans] = useState([]);
  const pollIntervalRef = useRef(null);

  const fetchActiveScans = async () => {
    try {
      const res = await fetch('http://localhost:5000/api/data/scans');
      if (!res.ok) return;
      const data = await res.json();
      
      const running = data.filter(s => s.status === 'Running' || s.status === 'Pending');
      setActiveScans(running);

      if (running.length === 0 && pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      } else if (running.length > 0 && !pollIntervalRef.current) {
        startPolling();
      }
    } catch (err) {
      console.error('Failed to fetch active scans:', err);
    }
  };

  const startPolling = () => {
    if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    pollIntervalRef.current = setInterval(fetchActiveScans, 3000);
  };

  useEffect(() => {
    fetchActiveScans();
    return () => {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    };
  }, []);

  const addScan = (scanId) => {
    // Force immediate fetch to pick up the new scan
    fetchActiveScans();
    if (!pollIntervalRef.current) startPolling();
  };

  return (
    <ScanContext.Provider value={{ activeScans, fetchActiveScans, addScan }}>
      {children}
    </ScanContext.Provider>
  );
};
