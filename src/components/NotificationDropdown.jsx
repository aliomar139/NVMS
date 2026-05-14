import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useNotifications } from '../context/NotificationContext';

const NotificationDropdown = ({ onClose }) => {
  const { notifications, markAsRead, markAllAsRead, clearAll, deleteNotification } = useNotifications();
  const navigate = useNavigate();
  const handleNotificationClick = (notification) => {
    markAsRead(notification.id);
    if (notification.link) {
      navigate(notification.link);
    }
    onClose();
  };

  const formatTimestamp = (isoString) => {
    const date = new Date(isoString);
    const now = new Date();
    const diff = now - date;

    if (diff < 60000) return 'Just now';
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
    return date.toLocaleDateString();
  };

  const groupedNotifications = notifications.reduce((groups, notification) => {
    const date = new Date(notification.timestamp);
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);
    let label = 'Earlier';

    if (date.toDateString() === today.toDateString()) label = 'Today';
    else if (date.toDateString() === yesterday.toDateString()) label = 'Yesterday';

    return {
      ...groups,
      [label]: [...(groups[label] || []), notification]
    };
  }, {});

  const severityStyle = (notification) => {
    const type = notification.severity || notification.type;
    if (type === 'critical' || type === 'error') return 'bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400';
    if (type === 'warning') return 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400';
    if (type === 'success') return 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400';
    return 'bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400';
  };

  const severityIcon = (notification) => {
    const type = notification.severity || notification.type;
    if (type === 'critical') return 'priority_high';
    if (type === 'error' || type === 'warning') return 'warning';
    if (type === 'success') return 'check_circle';
    return 'info';
  };

  return (
    <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white dark:bg-slate-800 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-700 z-50 overflow-hidden flex flex-col max-h-[500px] animate-fade-in origin-top-right">
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-700 flex justify-between items-center bg-slate-50/50 dark:bg-slate-800/50">
        <h3 className="font-bold text-slate-900 dark:text-white">Notifications</h3>
        <div className="flex gap-3">
          {notifications.length > 0 && (
            <button
              onClick={markAllAsRead}
              className="text-xs font-semibold text-primary hover:underline"
            >
              Mark all read
            </button>
          )}
          <button
            onClick={clearAll}
            className="text-xs font-semibold text-red-500 hover:underline"
          >
            Clear
          </button>
        </div>
      </div>

      {/* List */}
      <div className="overflow-y-auto flex-1">
        {notifications.length === 0 ? (
          <div className="px-6 py-10 text-center flex flex-col items-center gap-2">
            <span className="material-symbols-outlined text-4xl text-slate-300 dark:text-slate-600">notifications_off</span>
            <p className="text-slate-500 dark:text-slate-400 text-sm">No new notifications</p>
          </div>
        ) : (
          <div className="flex flex-col">
            {['Today', 'Yesterday', 'Earlier'].map(group => groupedNotifications[group]?.length ? (
              <div key={group}>
                <div className="sticky top-0 z-10 bg-white/95 dark:bg-slate-800/95 backdrop-blur px-4 py-2 text-[10px] font-black uppercase tracking-widest text-slate-400 border-b border-slate-100 dark:border-slate-700/50">
                  {group}
                </div>
            {groupedNotifications[group].map((n) => (
              <div
                key={n.id}
                onClick={() => handleNotificationClick(n)}
                className={`px-4 py-3 border-b border-slate-50 dark:border-slate-700/50 cursor-pointer transition-colors relative group ${n.read ? 'opacity-70 grayscale-[0.3]' : 'bg-primary/5 dark:bg-primary/10'
                  } hover:bg-slate-50 dark:hover:bg-slate-700/50`}
              >
                {!n.read && (
                  <div className="absolute left-1 top-1/2 -translate-y-1/2 w-1.5 h-1.5 bg-primary rounded-full"></div>
                )}

                <div className="flex gap-3 items-start">
                  <div className={`mt-1 size-8 rounded-full flex items-center justify-center shrink-0 ${severityStyle(n)}`}>
                    <span className="material-symbols-outlined text-[18px]">
                      {severityIcon(n)}
                    </span>
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className={`text-sm font-bold truncate ${n.read ? 'text-slate-600 dark:text-slate-400' : 'text-slate-900 dark:text-white'}`}>
                      {n.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                      {n.message}
                    </p>
                    <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1 font-medium italic">
                      {formatTimestamp(n.timestamp)}
                    </p>
                  </div>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteNotification(n.id);
                    }}
                    className="opacity-0 group-hover:opacity-100 p-1 hover:bg-slate-200 dark:hover:bg-slate-600 rounded transition-all"
                  >
                    <span className="material-symbols-outlined text-[16px] text-slate-400">close</span>
                  </button>
                </div>
              </div>
            ))}
              </div>
            ) : null)}
          </div>
        )}
      </div>

      {notifications.length > 0 && (
        <div
          onClick={() => { navigate('/activity'); onClose(); }}
          className="px-4 py-3 border-t border-slate-100 dark:border-slate-700 text-center text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-primary dark:hover:text-primary cursor-pointer transition-colors"
        >
          View activity center
        </div>
      )}
    </div>
  );
};

export default NotificationDropdown;
