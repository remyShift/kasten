// A plugin that stayed on API v1 (ADR 0031), bundled as a module script, for the e2e specs.
const show = (id, text) => (document.getElementById(id).textContent = text);

const { port, apiVersion } = await new Promise((resolve) => {
  addEventListener('message', (event) => {
    if (event.data?.type === 'init') resolve({ port: event.ports[0], apiVersion: event.data.apiVersion });
  });
});

let lastId = 0;
const ask = (request) =>
  new Promise((resolve) => {
    const id = (lastId += 1);
    port.addEventListener('message', function answered({ data }) {
      if (data.id !== id) return;
      port.removeEventListener('message', answered);
      resolve(data);
    });
    port.postMessage({ id, ...request });
  });
port.start();

const { body } = await ask({ type: 'listNotes' });
show('meta', `API v${apiVersion} · ${body.notes.length} notes`);
document.getElementById('create').addEventListener('click', async () => {
  const { status } = await ask({ type: 'createNote', name: 'Written by the first API', text: 'Never.' });
  show('outcome', `createNote ${status}`);
});
