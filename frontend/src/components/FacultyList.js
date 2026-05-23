import React from 'react';
import { formatStatus, formatDisplayDate, formatSlot, statusColors } from '../utils/format';

const FacultyCard = ({ faculty, notes, setNotes, onBookAppointment }) => {
  return (
    <div className="card mb-3">
      <div className="card-body">
        <h5 className="card-title">{faculty.name}</h5>
        <p className="card-text">
          <strong>Department:</strong> {faculty.department}<br />
          <strong>Subjects:</strong> {faculty.subjects || 'N/A'}
        </p>
        {faculty.availability && faculty.availability.length > 0 ? (
          <div className="mb-3">
            <h6>Availability:</h6>
            {faculty.availability.map(slot => (
              <div key={slot.id} className="d-flex justify-content-between align-items-center mb-2">
                <span>
                  {formatDisplayDate(slot.date)} {formatSlot(slot.start_time, slot.end_time)}
                </span>
                <span className={`badge bg-${statusColors[slot.status]}`}>
                  {formatStatus(slot.status)}
                </span>
                {slot.status === 'available' && (
                  <button
                    className="btn btn-sm btn-success"
                    onClick={() => onBookAppointment(slot)}
                  >
                    Book
                  </button>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-muted">No availability set</p>
        )}
        <div className="mt-3">
          <textarea
            className="form-control mb-2"
            placeholder="Add a note for your appointment request..."
            value={notes[faculty.id] || ''}
            onChange={(e) => setNotes(prev => ({ ...prev, [faculty.id]: e.target.value }))}
            rows="2"
          />
          <button
            className="btn btn-primary"
            onClick={() => onBookAppointment({ faculty_id: faculty.id, status: 'not_available' })}
          >
            Request Appointment
          </button>
        </div>
      </div>
    </div>
  );
};

const FacultyList = ({ faculty, notes, setNotes, onBookAppointment }) => {
  if (faculty.length === 0) {
    return <div className="alert alert-info">No faculty found matching your criteria.</div>;
  }

  return (
    <div>
      <h4 className="mb-3">Faculty Directory</h4>
      {faculty.map(fac => (
        <FacultyCard
          key={fac.id}
          faculty={fac}
          notes={notes}
          setNotes={setNotes}
          onBookAppointment={onBookAppointment}
        />
      ))}
    </div>
  );
};

export default FacultyList;