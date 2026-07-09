# Faculty Availability System

A complete faculty availability and appointment request system built with React, Node.js, Express, and MySQL.

## Features
- Student login and registration
- Faculty login and registration
- Faculty availability slot management
- Student appointment requests
- Faculty approval or rejection of requests
- Real-time notifications and updates
- Simple dashboard experience for both roles

## Project Structure
- backend/ - Express API and database layer
- frontend/ - React app for student and faculty dashboards

## Setup
1. Install backend dependencies:
   - cd backend
   - npm install
2. Install frontend dependencies:
   - cd frontend
   - npm install
3. Start the backend:
   - cd backend
   - npm start
4. Start the frontend:
   - cd frontend
   - npm start

## Environment
Create a .env file in the backend folder with:
- DB_HOST
- DB_USER
- DB_PASSWORD
- DB_NAME
- JWT_SECRET
- PORT

## Notes
The app is configured to run locally and is also ready for GitHub-style static hosting using the frontend build output.
