# No daemon: starting the app is the trigger

The app must reflect the vault without a hidden background process to monitor, so it is started by hand: on startup it rebuilds its index, and while it runs a file watcher keeps the index up to date. When the app is stopped nothing happens and the next start catches up; remote access therefore needs the machine on with the app running.
