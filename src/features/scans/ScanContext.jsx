import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { useNotifications } from '../../app/NotificationContext';
import { API_ORIGIN } from '../../lib/api';

const ScanContext = createContext();

export const useScan = () => useContext(ScanContext);

const ACTIVE_STATUSES = ['Running', 'Pending'];
const DISCOVERY_SCAN_TYPES = [
  'Full Discovery Scan',
  'Full Scan (Ports & OS)',
  'Deep Discovery (Aggressive)',
  'Quick Scan (Ping Sweep)'
];

const isActiveScan = (scan) => ACTIVE_STATUSES.includes(scan.status);
const isPortScan = (scan) => scan.scan_type === 'Port Scan';
const isDiscoveryScan = (scan) => DISCOVERY_SCAN_TYPES.includes(scan.scan_type);
const isAssessmentScan = (scan) => isActiveScan(scan) && !isPortScan(scan) && !isDiscoveryScan(scan);

export const ScanProvider = ({ children }) => {
  const [activeScans, setActiveScans] = useState([]);
  const { addNotification } = useNotifications();
  const pollIntervalRef = useRef(null);
  const notifiedScansRef = useRef(new Set());

  const fetchActiveScans = async () => {
    if (!localStorage.getItem('token')) return; // public pages have no session
    try {
      const res = await fetch(`${API_ORIGIN}/api/data/scans`);
      if (!res.ok) return;
      const data = await res.json();
      
      // Check for completed/failed scans that we haven't notified yet
      const currentUser = JSON.parse(localStorage.getItem('user') || '{}');
      const currentUserId = currentUser._id || currentUser.id;

      data.forEach(scan => {
        if ((scan.status === 'Completed' || scan.status === 'Failed' || scan.status === 'Cancelled') && 
            !notifiedScansRef.current.has(scan._id)) {
          
          // ONLY notify if the scan was triggered by the current user
          const triggerId = scan.triggered_by?._id || scan.triggered_by;
          if (triggerId && triggerId !== currentUserId) {
            // Not our scan, skip notification but mark as "seen" locally to avoid reprocessing
            notifiedScansRef.current.add(scan._id);
            return;
          }

          let title = 'Scan Update';
          let message = `Scan on ${scan.target_ip} has ${scan.status.toLowerCase()}.`;
          let type = scan.status === 'Completed' ? 'success' : scan.status === 'Failed' ? 'error' : 'info';

          if (scan.status === 'Completed') {
            title = 'Scan Completed';
            message = `${scan.scan_type || 'Scan'} for ${scan.target || 'target'} is finished.`;
          } else if (scan.status === 'Failed') {
            title = 'Scan Failed';
            message = `${scan.scan_type || 'Scan'} for ${scan.target || 'target'} failed: ${scan.error_message || 'Unknown error'}`;
          }

          addNotification({
            title,
            message,
            type,
            link: '/scans-history',
            scanId: scan._id
          });

          notifiedScansRef.current.add(scan._id);
        }
      });

      const running = data.filter(isActiveScan);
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
    pollIntervalRef.current = setInterval(fetchActiveScans, 5000);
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

  const activePortScans = activeScans.filter(isPortScan);
  const activeDiscoveryScans = activeScans.filter(isDiscoveryScan);
  const activeAssessmentScans = activeScans.filter(isAssessmentScan);

  return (
    <ScanContext.Provider value={{ activeScans, activeAssessmentScans, activeDiscoveryScans, activePortScans, fetchActiveScans, addScan }}>
      {children}
    </ScanContext.Provider>
  );
};
