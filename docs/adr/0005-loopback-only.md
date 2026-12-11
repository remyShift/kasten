# The app only answers this machine

The app serves full note bodies and vault attachments without authentication, so it must not be reachable from the network. Both scripts bind to 127.0.0.1, and a proxy refuses any request whose Host header is not a loopback name, which also defeats DNS rebinding from a web page. Remote access, if ever needed, goes through an explicit opt-in (for example a tunnel with its own authentication), not through opening the port.
