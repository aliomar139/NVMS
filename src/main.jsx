import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './app/App';
import { installApiClient } from './lib/apiClient';

// Install the global fetch interceptor before anything renders so every
// backend request automatically carries the auth token.
installApiClient();

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
