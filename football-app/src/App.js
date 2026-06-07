import './App.css';
import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { TeamSearch } from './teamSearch';
import { LoginPage } from './LoginPage';
import { RegisterPage } from './RegisterPage';

const STATUS_URL = 'https://localhost:8000/auth/status';

function ProtectedRoute({ isAuthenticated, element }) {
  if (isAuthenticated === null) return null;
  return isAuthenticated ? element : <Navigate to="/login" />;
}

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(null);

  useEffect(() => {
    fetch(STATUS_URL, {
      credentials: 'include'
    })
    .then((response) => {
      setIsAuthenticated(response.ok);
    })
    .catch(() => {
      setIsAuthenticated(false);
    });
  }, []);

  return (
    <BrowserRouter>
      <div className='app'>
        <Routes>
          <Route path="/" element={<ProtectedRoute isAuthenticated={isAuthenticated} element={<TeamSearch setIsAuthenticated={setIsAuthenticated} />} /> } />
          <Route path="/login" element={<LoginPage setIsAuthenticated={setIsAuthenticated} />} />
          <Route path="/register" element={<RegisterPage />} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}

export default App;