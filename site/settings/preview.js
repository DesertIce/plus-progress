import { applyTheme, readThemeParams } from '../theme.js';

const params = new URLSearchParams(window.location.search);
const overlay = document.getElementById('overlay');
overlay.dataset.style = params.get('style') === 'text' ? 'text' : 'default';
overlay.style.setProperty('--progress', '52%');
applyTheme(overlay, readThemeParams(params));
overlay.hidden = false;
