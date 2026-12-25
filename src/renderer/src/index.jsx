import React from 'react';
import ReactDOM from 'react-dom';
import '/src/assets/index.css';
import { HashRouter as Router } from 'react-router-dom';
import { Main } from './views';

// Hash routing, because the packaged app is served from a file:// URL, which has no server
// to answer deep links.
ReactDOM.render(
    <React.StrictMode>
        <Router>
            <Main />
        </Router>
    </React.StrictMode>,
    document.getElementById('root')
);
