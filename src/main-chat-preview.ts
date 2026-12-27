import { mount } from 'svelte';
import ChatPanelPreview from './features/chat/ChatPanelPreview.svelte';
import './app/styles/fonts.css';
import './app/styles/tokens.css';
import './app/styles/base.css';

const target = document.getElementById('app');

if (!target) {
  throw new Error('Missing #app mount target');
}

try {
  mount(ChatPanelPreview, { target });
} catch (error) {
  console.error(error);
  target.textContent = '';
  const message = document.createElement('h1');
  message.textContent = 'Something went wrong';
  const detail = document.createElement('p');
  detail.textContent = 'The chat preview could not start. Reload the page to try again.';
  target.append(message, detail);
}
