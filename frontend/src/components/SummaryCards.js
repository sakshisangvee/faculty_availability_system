import React from 'react';

const SummaryCard = ({ number, label }) => (
  <div className="card text-center p-3">
    <div className="card-body">
      <h3 className="card-title text-primary">{number}</h3>
      <p className="card-text text-muted">{label}</p>
    </div>
  </div>
);

const SummaryCards = ({ facultyCount, requestsCount, pendingCount }) => {
  return (
    <div className="row mb-4">
      <div className="col-md-4">
        <SummaryCard number={facultyCount} label="Registered Faculty" />
      </div>
      <div className="col-md-4">
        <SummaryCard number={requestsCount} label="Total Requests" />
      </div>
      <div className="col-md-4">
        <SummaryCard number={pendingCount} label="Pending Replies" />
      </div>
    </div>
  );
};

export default SummaryCards;