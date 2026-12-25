import { mount } from 'svelte';
import SettingsPageEntry from './features/settings/SettingsPageEntry.svelte';
import './app/styles/fonts.css';
import './app/styles/tokens.css';
import './app/styles/base.css';

const target = document.getElementById('app');

if (!target) {
  throw new Error('Missing #app mount target');
}

try {
  mount(SettingsPageEntry, { target });
} catch (error) {
  console.error(error);
  target.textContent = '';
  const message = document.createElement('h1');
  message.textContent = 'Something went wrong';
  const detail = document.createElement('p');
  detail.textContent = 'The Settings could not start. Reload the page to try again.';
  target.append(message, detail);
}
