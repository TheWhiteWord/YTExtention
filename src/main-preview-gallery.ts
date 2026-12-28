import { mount } from 'svelte';
import PreviewGallery from './features/preview/PreviewGallery.svelte';
import './app/styles/fonts.css';
import './app/styles/tokens.css';
import './app/styles/base.css';

const target = document.getElementById('app');

if (!target) {
  throw new Error('Missing #app mount target');
}

mount(PreviewGallery, { target });
