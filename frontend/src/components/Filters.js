import React from 'react';

const Filters = ({ filters, setFilters, departments, subjects, onApply }) => {
  const handleChange = (e) => {
    const { name, value } = e.target;
    setFilters(prev => ({ ...prev, [name]: value }));
  };

  return (
    <div className="card mb-4">
      <div className="card-header">
        <h5 className="mb-0">🔍 Search Faculty</h5>
      </div>
      <div className="card-body">
        <div className="row g-3">
          <div className="col-md-4">
            <select
              name="department"
              value={filters.department}
              onChange={handleChange}
              className="form-select"
            >
              <option value="">All Departments</option>
              {departments.map(dept => (
                <option key={dept} value={dept}>{dept}</option>
              ))}
            </select>
          </div>
          <div className="col-md-4">
            <select
              name="subject"
              value={filters.subject}
              onChange={handleChange}
              className="form-select"
            >
              <option value="">All Subjects</option>
              {subjects.map(subj => (
                <option key={subj} value={subj}>{subj}</option>
              ))}
            </select>
          </div>
          <div className="col-md-4">
            <select
              name="status"
              value={filters.status}
              onChange={handleChange}
              className="form-select"
            >
              <option value="">All Statuses</option>
              <option value="available">Available</option>
              <option value="busy">Busy</option>
              <option value="in_class">In Class</option>
              <option value="not_available">Not Available</option>
            </select>
          </div>
        </div>
        <div className="mt-3">
          <button className="btn btn-primary me-2" onClick={onApply}>
            Apply Filters
          </button>
          <button
            className="btn btn-secondary"
            onClick={() => setFilters({ department: '', subject: '', status: '' })}
          >
            Clear
          </button>
        </div>
      </div>
    </div>
  );
};

export default Filters;