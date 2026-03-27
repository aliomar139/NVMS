import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import ReportForm from '../components/reports/ReportForm';
import LinkedItems from '../components/reports/LinkedItems';

const ShiftReports = () => {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    officerId: '',
    officerName: '',
    shiftDateTime: new Date().toISOString().slice(0, 16),
    activityLog: '',
    review: false
  });

  useEffect(() => {
    const savedUser = localStorage.getItem('user');
    if (savedUser) {
      const user = JSON.parse(savedUser);
      setFormData(prev => ({
        ...prev,
        officerId: user._id || user.id,
        officerName: user.name || ''
      }));
    }
  }, []);

  const [linkedItems, setLinkedItems] = useState([
    { id: 1, type: 'alert', title: 'Alert ID: #SOC-9921', description: 'Suspicious SSH Login Attempt', icon: 'priority_high', color: 'text-red-500' },
    { id: 2, type: 'scan', title: 'Scan: Network-DMZ-01', description: 'Completed: 14:30 UTC', icon: 'analytics', color: 'text-primary' }
  ]);

  const handleRemoveItem = (id) => {
    setLinkedItems(linkedItems.filter(item => item.id !== id));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    try {
      const response = await fetch('http://localhost:5000/api/data/reports', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...formData,
          linkedScans: linkedItems.filter(i => i.type === 'scan').map(i => i.id),
          linkedAlerts: linkedItems.filter(i => i.type === 'alert').map(i => i.title)
        }),
      });

      if (response.ok) {
        alert('Report submitted successfully!');
        navigate('/reports-history'); 
      } else {
        const errorData = await response.json();
        alert(`Error: ${errorData.error || 'Failed to submit report'}`);
      }
    } catch (error) {
      console.error('Error submitting report:', error);
      alert('Network error - check if server is running.');
    }
  };

  return (
    <div className="flex flex-col gap-8 max-w-4xl mx-auto">
      <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 text-sm">
        <span>Reports</span>
        <span className="material-symbols-outlined text-xs">chevron_right</span>
        <span className="text-slate-900 dark:text-slate-100 font-medium">Submit Shift Activity</span>
      </div>

      <div>
        <h1 className="text-slate-900 dark:text-slate-100 text-3xl font-black leading-tight tracking-tight">
          Shift Activity Report
        </h1>
        <p className="text-slate-500 dark:text-slate-400 mt-2">
          Log detailed observations, incidents handled, and vulnerability findings for formal documentation.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-8">
        <ReportForm formData={formData} setFormData={setFormData} />
        <LinkedItems items={linkedItems} onRemoveItem={handleRemoveItem} />

        <div className="flex items-center justify-between pt-6 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="review"
              checked={formData.review}
              onChange={(e) => setFormData({ ...formData, review: e.target.checked })}
              className="rounded text-primary focus:ring-primary bg-transparent border-slate-300 dark:border-slate-700"
            />
            <label htmlFor="review" className="text-sm text-slate-500 dark:text-slate-400">
              Mark for supervisor review
            </label>
          </div>

          <div className="flex gap-4">
            <button
              type="button"
              className="px-6 py-2.5 rounded-lg text-slate-700 dark:text-slate-300 font-bold text-sm bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
              onClick={() => alert('Draft saved (demo).')}
            >
              Save Draft
            </button>
            <button
              type="submit"
              className="px-8 py-2.5 rounded-lg bg-primary text-white font-bold text-sm hover:bg-primary/90 transition-colors shadow-lg shadow-primary/20"
            >
              Submit Final Report
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

export default ShiftReports;
