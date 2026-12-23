# Kasten speaks to a search server with its own MCP client

Semantic search asks an MCP server that the user configured. Kasten reached it through the official SDK, of which it used three things: start the program, agree on a version, call one tool. Bundled, that part of the SDK weighs 282 KB, most of it schema validation. The Obsidian plugin will have the archivist too, and its whole `main.js` has to stay under a limit close to twice that.

`src/archivist/mcp-client.ts` does these three things over the server's input and output, one JSON message per line. It keeps what the SDK did for its caller: the server gets a short list of environment variables and none of the user's secrets, a message of more than ten million characters ends it, a slow call is given up without losing the connection, and closing asks the server to end before it is made to.

The SDK stays as a development dependency. The server of the tests is built with it, so the client is held to what the official side says, and `raw-server.mjs` does what that one never would: print beside its messages, cut a character in two, ignore the request to stop.

## Considered Options

- **The SDK on the site, a small client in the plugin:** rejected. The plugin uses Kasten's modules as they are, and two clients would find different notes the day one of them changes.
- **The SDK without its validation:** rejected. It is not offered: the client imports its schemas whole.
- **Asking the server over HTTP:** rejected. The servers users have, such as those of their notes, are started as programs.

## Consequences

- Only tools are called, and only their text is read. Resources, prompts and servers reached over HTTP would each be new code.
- A new version of the protocol has to be added to `KNOWN_VERSIONS`. Servers answer with an older one they share, so this can wait.
