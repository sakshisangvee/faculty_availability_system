import React from 'react';

const Header = ({ title, subtitle, currentTime, onLogout }) => {
  return (
    <div className="d-flex justify-content-between align-items-center mb-4">
      <div>
        <h2 className="mb-1">{title}</h2>
        <p className="text-muted mb-1">{subtitle}</p>
        <small className="text-muted">Current Time: {currentTime.toLocaleString()}</small>
      </div>
      <button className="btn btn-outline-danger" onClick={onLogout}>
        Logout
      </button>
    </div>
  );
};

export default Header;