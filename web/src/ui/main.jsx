import { render } from 'preact';
import '@fontsource-variable/instrument-sans';
import './style.css';
import { App } from './app.jsx';

const root = document.getElementById('app');
root.textContent = '';
render(<App />, root);
