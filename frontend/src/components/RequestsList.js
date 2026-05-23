import React from 'react';
import { formatStatus, formatDisplayDateTime } from '../utils/format';

const RequestItem = ({ request, onDelete }) => {
  return (
    <div className="card mb-2">
      <div className="card-body d-flex justify-content-between align-items-center">
        <div>
          <h6 className="card-title mb-1">
            To: {request.faculty_name} ({request.department})
          </h6>
          <p className="card-text mb-1">{request.message}</p>
          <small className="text-muted">
            {formatDisplayDateTime(request.created_at)}
            {request.scheduled_time && ` | Scheduled: ${formatDisplayDateTime(request.scheduled_time)}`}
          </small>
        </div>
        <div className="d-flex align-items-center">
          <span className={`badge bg-${request.status === 'accepted' ? 'success' : request.status === 'rejected' ? 'danger' : 'warning'} me-2`}>
            {formatStatus(request.status)}
          </span>
          {request.status === 'pending' && (
            <button
              className="btn btn-sm btn-outline-danger"
              onClick={() => onDelete(request.id)}
            >
              Delete
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

const RequestsList = ({ requests, onDelete }) => {
  if (requests.length === 0) {
    return <div className="alert alert-info">No appointment requests yet.</div>;
  }

  return (
    <div className="card">
      <div className="card-header">
        <h5 className="mb-0">My Appointment Requests</h5>
      </div>
      <div className="card-body">
        {requests.map(request => (
          <RequestItem key={request.id} request={request} onDelete={onDelete} />
        ))}
      </div>
    </div>
  );
};

export default RequestsList;