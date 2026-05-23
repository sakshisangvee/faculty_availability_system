import React from 'react';
import { formatDisplayDateTime } from '../utils/format';

const NotificationItem = ({ notification, onMarkAsRead }) => {
  return (
    <div className={`card mb-2 ${!notification.is_read ? 'border-primary' : ''}`}>
      <div className="card-body d-flex justify-content-between align-items-start">
        <div className="flex-grow-1">
          <p className="card-text mb-1">{notification.message}</p>
          <small className="text-muted">{formatDisplayDateTime(notification.created_at)}</small>
        </div>
        {!notification.is_read && (
          <button
            className="btn btn-sm btn-outline-primary ms-2"
            onClick={() => onMarkAsRead(notification.id)}
          >
            Mark Read
          </button>
        )}
      </div>
    </div>
  );
};

const NotificationsList = ({ notifications, onMarkAsRead }) => {
  if (notifications.length === 0) {
    return <div className="alert alert-info">No notifications.</div>;
  }

  return (
    <div className="card">
      <div className="card-header">
        <h5 className="mb-0">Notifications</h5>
      </div>
      <div className="card-body">
        {notifications.map(notification => (
          <NotificationItem
            key={notification.id}
            notification={notification}
            onMarkAsRead={onMarkAsRead}
          />
        ))}
      </div>
    </div>
  );
};

export default NotificationsList;