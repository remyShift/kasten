import { createRoot } from 'react-dom/client';
import { App, readFolder } from './App';
import { connect } from './kasten';
import './styles.css';

async function start(root: HTMLElement) {
  const kasten = await connect(window);
  // The frame is a document of its own: it does not inherit Kasten's lang, which screen readers need.
  document.documentElement.lang = kasten.init.locale;
  createRoot(root).render(<App kasten={kasten} first={await readFolder(kasten)} />);
}

const root = document.getElementById('root');
if (root) void start(root);
