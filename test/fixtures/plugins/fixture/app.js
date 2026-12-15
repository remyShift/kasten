// A plugin that exercises the whole API v2 (ADR 0031, 0035), for the e2e specs.
let port = null;
let nextId = 0;
const pending = new Map();
const show = (id, text) => (document.getElementById(id).textContent = text);

const ask = (request) =>
  new Promise((resolve) => {
    nextId += 1;
    pending.set(nextId, resolve);
    port.postMessage({ id: nextId, ...request });
  });

addEventListener('message', async (event) => {
  if (event.data?.type !== 'init' || port) return;
  port = event.ports[0];
  port.onmessage = ({ data }) => {
    pending.get(data.id)?.(data);
    pending.delete(data.id);
  };
  const { locale, settings, tokens } = event.data;
  document.body.style.color = tokens.colors.ink;
  show('meta', `${settings.tabLabel} · ${settings.folder} · ${locale} · ${settings.greeting ?? ''}`);
  loadTypefaces(tokens.typefaces);
  await renderNotes();
});

async function loadTypefaces(typefaces) {
  const loads = typefaces.map((face) =>
    new FontFace(face.family, `url(${face.url})`, { weight: face.weight, style: face.style })
      .load()
      .then((loaded) => document.fonts.add(loaded)),
  );
  const results = await Promise.allSettled(loads);
  show('fonts', `fonts ${results.filter((result) => result.status === 'fulfilled').length}/${results.length}`);
}

async function renderNotes() {
  const { body } = await ask({ type: 'listNotes' });
  const list = document.getElementById('notes');
  list.replaceChildren();
  for (const note of body.notes.filter((each) => each.properties.status)) {
    const item = document.createElement('li');
    item.append(`${note.title}: ${note.properties.status} `);
    item.append(
      button(`Advance ${note.title}`, async () => {
        const next = body.statuses[(body.statuses.indexOf(note.properties.status) + 1) % body.statuses.length];
        const reply = await ask({
          type: 'setProperties',
          path: note.path,
          set: { status: next },
          expect: { status: note.properties.status },
        });
        show('outcome', `setProperties ${reply.status}`);
        await renderNotes();
      }),
      button(`Open ${note.title}`, () => ask({ type: 'openNote', path: note.path })),
    );
    list.append(item);
  }
}

function button(label, onClick) {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = label;
  element.addEventListener('click', onClick);
  return element;
}

document.getElementById('fetch').addEventListener('click', () =>
  fetch('/api/vault').then(
    () => show('outcome', 'fetch ok'),
    () => show('outcome', 'fetch blocked'),
  ),
);
document.getElementById('outside').addEventListener('click', async () => {
  const reply = await ask({ type: 'readNote', path: 'Inbox/idea.md' });
  show('outcome', `readNote ${reply.status}`);
});
document.getElementById('web').addEventListener('click', () =>
  ask({ type: 'openLink', url: 'https://example.com/jobs/acme-frontend' }),
);
// The note this plugin writes, and the version of the body it last read or wrote.
let written = null;
document.getElementById('create').addEventListener('click', async () => {
  const reply = await ask({ type: 'createNote', name: 'Written by a plugin', text: 'First text.\n' });
  if (reply.status === 200) written = reply.body;
  show('outcome', `createNote ${reply.status}`);
});
document.getElementById('rewrite').addEventListener('click', async () => {
  const text = 'Second text, see [[CQRS]].\n';
  const reply = await ask({ type: 'setBody', path: written.path, text, version: written.version });
  written = { path: written.path, version: reply.body.version };
  show('outcome', `setBody ${reply.status} ${reply.body.body ?? ''}`.trim());
});
document.getElementById('follow').addEventListener('click', () =>
  ask({ type: 'openWikilink', path: written.path, target: 'CQRS' }),
);
// A plain link, as a plugin would show one without sending it through openLink.
document.getElementById('leave').addEventListener('click', () => {
  const link = document.createElement('a');
  link.href = 'elsewhere.html';
  link.click();
});
