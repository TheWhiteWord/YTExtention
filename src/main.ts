import { mount } from 'svelte';
import SidePanel from './features/chat/SidePanel.svelte';
import './app/styles/fonts.css';
import './app/styles/tokens.css';
import './app/styles/base.css';

const target = document.getElementById('app');

if (!target) {
  throw new Error('Missing #app mount target');
}

try {
  mount(SidePanel, { target });
} catch (error) {
  console.error(error);
  target.textContent = '';
  const message = document.createElement('h1');
  message.textContent = 'Something went wrong';
  const detail = document.createElement('p');
  detail.textContent = 'The UI could not start. Reload the extension to try again.';
  target.append(message, detail);
}
